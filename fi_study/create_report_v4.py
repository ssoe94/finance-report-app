import pandas as pd
import plotly.graph_objects as go
import plotly.express as px
import numpy as np

CHART_HEIGHT = 450
CURRENCY_UNIT_DIVISOR = 1e4  # convert to 만(万) 단위 표시
CURRENCY_LABEL = '万 RMB'


def clean_and_load_data(file_path='summary.xlsx', sheet_name='FS'):
    """Load data from Excel, clean it, and return a sanitized DataFrame plus account tags."""
    try:
        df = pd.read_excel(file_path, sheet_name=sheet_name)
        account_col_name = df.columns[0]
        df[account_col_name] = df[account_col_name].ffill().astype(str).str.strip()

        tag_col_name = None
        meta_cols = []
        for col in df.columns[1:]:
            if isinstance(col, str):
                col_key = col.strip().lower()
                if col_key == 'tag':
                    tag_col_name = col
                if col_key in {'tag', 'remark', '비고'}:
                    meta_cols.append(col)

        if tag_col_name and tag_col_name in df.columns:
            tag_values = df[tag_col_name]
        else:
            tag_values = pd.Series([None] * len(df))

        renamed_accounts = []
        renamed_tags = []
        dup_tracker = {}
        for idx, label in enumerate(df[account_col_name]):
            tag_value = tag_values.iloc[idx] if idx < len(tag_values) else None
            count = dup_tracker.get(label, 0)
            if label == '기타':
                if count == 0:
                    new_label = '기타(제조)'
                elif count == 1:
                    new_label = '기타(판관비)'
                else:
                    new_label = f'기타_{count + 1}'
            else:
                new_label = label if count == 0 else f'{label}_{count + 1}'
            dup_tracker[label] = count + 1
            renamed_accounts.append(new_label)
            renamed_tags.append(tag_value)

        df[account_col_name] = renamed_accounts
        if meta_cols:
            df = df.drop(columns=meta_cols, errors='ignore')
        df = df.set_index(account_col_name)
        df = df.apply(pd.to_numeric, errors='coerce').fillna(0)
        tag_map = pd.Series(renamed_tags, index=renamed_accounts)
        return df, tag_map
    except FileNotFoundError:
        return None, None
    except Exception as e:
        print(f"An error occurred: {e}")
        return None, None


def analyze_and_generate_report(df, tag_map=None):
    """Perform analysis and build the HTML report."""

    def sum_accounts(items):
        total = pd.Series(0, index=df.columns, dtype=float)
        for entry in items:
            name = entry
            weight = 1
            if isinstance(entry, tuple):
                name, weight = entry
            if name not in df.index:
                continue
            total = total + df.loc[name] * weight
        return total

    segments = ['NT', 'ES', 'HT', 'PN']

    def normalize_tag(value):
        if value is None or (isinstance(value, float) and np.isnan(value)):
            return None
        tag_str = str(value).strip().lower()
        if not tag_str:
            return None
        if '변동' in tag_str or 'variable' in tag_str:
            return 'variable'
        if 'core' in tag_str:
            return 'core_fixed'
        if 'semi' in tag_str:
            return 'semi_fixed'
        if 'disc' in tag_str or '일회' in tag_str:
            return 'discretionary'
        if '고정' in tag_str:
            return 'core_fixed'
        return None

    tag_categories = {key: [] for key in ['variable', 'core_fixed', 'semi_fixed', 'discretionary']}
    exclude_totals = {'재료비', '노무비', '제조경비', '관리, 재무비용'}
    exclude_totals_norm = {name.strip().lower() for name in exclude_totals}
    if isinstance(tag_map, (pd.Series, dict)):
        tag_iter = tag_map.items() if isinstance(tag_map, dict) else tag_map.items()
        for account, raw_tag in tag_iter:
            if account not in df.index:
                continue
            category = normalize_tag(raw_tag)
            if category:
                base_name = str(account).strip().lower()
                if base_name in exclude_totals_norm:
                    continue
                tag_categories[category].append(account)

    def apply_discretionary_weights(accounts):
        income_keywords = ['수익', 'revenue', 'income']
        weighted = []
        for entry in accounts:
            if isinstance(entry, tuple):
                weighted.append(entry)
                continue
            lower_name = str(entry).lower()
            weight = -1 if any(keyword in lower_name for keyword in income_keywords) else 1
            weighted.append((entry, weight))
        return weighted

    var_cost_items = []
    for seg in segments:
        var_cost_items.extend([
            f'원료비 - {seg}', f'부자재비 - {seg}', f'반제품 - {seg}', f'시간제 근로자 인건비 - {seg}'
        ])

    fixed_mfg_cost_items = [
        '정규직 인건비 - NT', '정규직 인건비 - PN', '정규직 인건비 - ES', '정규직 인건비 - HT',
        '제조경비', '외주가공비', '수선소모비', '감가상각비', '전력비', '사회보험료', '임차료', '기타(제조)'
    ]

    sga_items = [
        '판매비', '관리, 재무비용', '급여', '복리후생비', '사무용품비', '접대비',
        '차량운행비', '은행이자', '기타(판관비)'
    ]

    variable_accounts = tag_categories['variable'] if tag_categories['variable'] else var_cost_items
    core_fixed_accounts = tag_categories['core_fixed'] if tag_categories['core_fixed'] else fixed_mfg_cost_items
    semi_fixed_accounts = tag_categories['semi_fixed'] if tag_categories['semi_fixed'] else sga_items
    discretionary_accounts_raw = tag_categories['discretionary'] if tag_categories['discretionary'] else [('기타 영업 수익', -1), '기타 영업 비용']
    discretionary_accounts = apply_discretionary_weights(discretionary_accounts_raw)

    sales = df.loc['월매출액']
    var_costs = sum_accounts(variable_accounts)
    fixed_mfg_costs = sum_accounts(fixed_mfg_cost_items)
    sga = sum_accounts(sga_items)
    core_fixed_costs = sum_accounts(core_fixed_accounts)
    semi_fixed_costs = sum_accounts(semi_fixed_accounts)
    discretionary_costs = sum_accounts(discretionary_accounts)

    contribution_margin = sales - var_costs
    core_operating_profit = contribution_margin - core_fixed_costs
    run_rate_operating_profit = core_operating_profit - semi_fixed_costs
    model_operating_profit = run_rate_operating_profit
    total_fixed_costs = core_fixed_costs + semi_fixed_costs
    reported_operating_profit = run_rate_operating_profit - discretionary_costs
    actual_operating_profit = df.loc['영업이익']

    total_sales_sum = sales.sum()
    avg_sales = sales.mean()
    avg_cm_ratio = (contribution_margin.sum() / total_sales_sum) if total_sales_sum else 0
    avg_core_fixed_costs = core_fixed_costs.mean()
    avg_semi_fixed_costs = semi_fixed_costs.mean()
    avg_discretionary_costs = discretionary_costs.mean()
    avg_total_fixed_costs = total_fixed_costs.mean()
    lookback_months = min(12, len(sales))

    def recent_median(series):
        if lookback_months == 0:
            return np.nan
        recent = series.tail(lookback_months)
        med = recent.median()
        if pd.isna(med):
            med = series.median()
        return med

    cm_ratio_series = contribution_margin / sales.replace(0, np.nan)
    median_cm_ratio = recent_median(cm_ratio_series)
    if pd.isna(median_cm_ratio) or median_cm_ratio <= 0:
        median_cm_ratio = avg_cm_ratio if avg_cm_ratio > 0 else np.nan

    median_core_fixed_costs = recent_median(core_fixed_costs)
    if pd.isna(median_core_fixed_costs):
        median_core_fixed_costs = avg_core_fixed_costs

    median_semi_fixed_costs = recent_median(semi_fixed_costs)
    if pd.isna(median_semi_fixed_costs):
        median_semi_fixed_costs = avg_semi_fixed_costs

    median_discretionary_costs = recent_median(discretionary_costs)
    if pd.isna(median_discretionary_costs):
        median_discretionary_costs = avg_discretionary_costs

    core_bep = median_core_fixed_costs / median_cm_ratio if median_cm_ratio else np.inf
    run_rate_bep = (median_core_fixed_costs + median_semi_fixed_costs) / median_cm_ratio if median_cm_ratio else np.inf
    reported_bep = (median_core_fixed_costs + median_semi_fixed_costs + median_discretionary_costs) / median_cm_ratio if median_cm_ratio else np.inf
    bep_sales = run_rate_bep
    target_cm_ratio = avg_cm_ratio + 0.05
    target_fixed_costs = avg_total_fixed_costs * 0.95
    target_bep_vc_redux = avg_total_fixed_costs / target_cm_ratio if target_cm_ratio else np.inf
    target_bep_fc_redux = target_fixed_costs / avg_cm_ratio if avg_cm_ratio else np.inf
    combined_bep = target_fixed_costs / target_cm_ratio if target_cm_ratio else np.inf

    summary_df = pd.DataFrame({
        'Sales': sales,
        'Variable_Costs': var_costs,
        'Contribution_Margin': contribution_margin,
        'Core_Fixed_Costs': core_fixed_costs,
        'Semi_Fixed_Costs': semi_fixed_costs,
        'Discretionary_Costs': discretionary_costs,
        'Core_Operating_Profit': core_operating_profit,
        'Run_Rate_Operating_Profit': run_rate_operating_profit,
        'Fixed_Mfg_Costs': fixed_mfg_costs,
        'SG&A': sga,
        'Total_Fixed_Costs': total_fixed_costs,
        'Model_Operating_Profit': model_operating_profit,
        'Reported_Operating_Profit': reported_operating_profit,
        'Actual_Operating_Profit': actual_operating_profit
    })
    summary_df.index = pd.to_datetime(summary_df.index)
    summary_df['Month'] = summary_df.index.strftime('%Y-%m')
    summary_df['CM_Ratio'] = summary_df['Contribution_Margin'] / summary_df['Sales'].replace(0, np.nan)
    summary_df['BEP_Safety_Margin'] = (summary_df['Sales'] - bep_sales) / summary_df['Sales'].replace(0, np.nan)
    summary_df['Fixed_Cost_Coverage'] = summary_df['Contribution_Margin'] / summary_df['Total_Fixed_Costs'].replace(0, np.nan)
    summary_df['Operating_Profit_Gap'] = summary_df['Actual_Operating_Profit'] - summary_df['Model_Operating_Profit']
    gap_threshold = pd.Series(np.maximum(summary_df['Sales'].values * 0.05, 100000), index=summary_df.index)
    summary_df['Gap_Flag'] = summary_df['Operating_Profit_Gap'].abs() > gap_threshold

    deficit_df = summary_df.loc[summary_df['Actual_Operating_Profit'] < 0, ['Month', 'Actual_Operating_Profit', 'Model_Operating_Profit']]

    segment_rows = []
    for seg in segments:
        sales_keys = [f'자체생산 매출 - {seg}', f'외주생산 매출 - {seg}']
        seg_sales_series = sum_accounts(sales_keys)
        seg_sales = seg_sales_series.sum()
        if seg_sales <= 0:
            continue
        seg_var_series = sum_accounts([
            f'원료비 - {seg}', f'부자재비 - {seg}', f'반제품 - {seg}', f'시간제 근로자 인건비 - {seg}'
        ])
        seg_var = seg_var_series.sum()
        seg_cm = seg_sales - seg_var
        seg_ratio = seg_cm / seg_sales if seg_sales else np.nan
        segment_rows.append({'Segment': seg, 'Sales': seg_sales, 'Contribution_Margin': seg_cm, 'CM_Ratio': seg_ratio})
    segment_df = pd.DataFrame(segment_rows).sort_values('CM_Ratio', ascending=False)

    scenario_df = pd.DataFrame([
        {'시나리오': '현재', '공헌이익률': avg_cm_ratio, '월 고정비': avg_total_fixed_costs, 'BEP': bep_sales},
        {'시나리오': '변동비 개선(+5%p)', '공헌이익률': target_cm_ratio, '월 고정비': avg_total_fixed_costs, 'BEP': target_bep_vc_redux},
        {'시나리오': '고정비 5% 절감', '공헌이익률': avg_cm_ratio, '월 고정비': target_fixed_costs, 'BEP': target_bep_fc_redux},
        {'시나리오': '동시 실행', '공헌이익률': target_cm_ratio, '월 고정비': target_fixed_costs, 'BEP': combined_bep}
    ])

    sales_chart = summary_df['Sales'] / CURRENCY_UNIT_DIVISOR
    actual_chart = summary_df['Actual_Operating_Profit'] / CURRENCY_UNIT_DIVISOR
    model_chart = summary_df['Model_Operating_Profit'] / CURRENCY_UNIT_DIVISOR
    bep_chart = (np.repeat(bep_sales, len(summary_df)) / CURRENCY_UNIT_DIVISOR) if np.isfinite(bep_sales) else np.repeat(np.nan, len(summary_df))
    min_profit_m = min(actual_chart.min(), model_chart.min(), 0)
    max_value_m = max(sales_chart.max(), actual_chart.max(), model_chart.max()) * 1.1
    y_range = [min_profit_m * 1.2 if min_profit_m < 0 else 0, max_value_m]

    fig_perf = go.Figure()
    fig_perf.add_trace(go.Bar(
        x=summary_df['Month'],
        y=sales_chart,
        name='매출',
        marker_color='#4e79a7',
        yaxis='y',
        customdata=summary_df['Sales'],
        hovertemplate='매출 %{customdata:,.0f} RMB<extra></extra>'
    ))
    fig_perf.add_trace(go.Scatter(
        x=summary_df['Month'],
        y=actual_chart,
        name='실제 영업이익',
        mode='lines+markers',
        line=dict(color='#f28e2b'),
        yaxis='y2',
        customdata=summary_df['Actual_Operating_Profit'],
        hovertemplate='실제 영업이익 %{customdata:,.0f} RMB<extra></extra>'
    ))
    fig_perf.add_trace(go.Scatter(
        x=summary_df['Month'],
        y=model_chart,
        name='모델 영업이익',
        mode='lines+markers',
        line=dict(color='#e15759', dash='dot'),
        yaxis='y2',
        customdata=summary_df['Model_Operating_Profit'],
        hovertemplate='모델 영업이익 %{customdata:,.0f} RMB<extra></extra>'
    ))
    if np.isfinite(bep_sales):
        fig_perf.add_trace(go.Scatter(
            x=summary_df['Month'],
            y=bep_chart,
            name='손익분기점(BEP)',
            mode='lines',
            line=dict(color='#59a14f', dash='dash'),
            yaxis='y',
            hovertemplate=f'BEP %{{y:.2f}}{CURRENCY_LABEL}<extra></extra>'
        ))
    fig_perf.update_layout(
        title='월별 매출 vs. 영업이익 (실제/모델)',
        height=CHART_HEIGHT,
        yaxis=dict(
            title=f'매출 ({CURRENCY_LABEL})',
            zeroline=True,
            zerolinecolor='#6c757d',
            zerolinewidth=2,
            range=y_range
        ),
        yaxis2=dict(
            title=f'영업이익 ({CURRENCY_LABEL})',
            overlaying='y',
            side='right',
            matches='y',
            zeroline=True,
            zerolinecolor='#6c757d',
            zerolinewidth=2
        ),
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1)
    )

    gap_colors = ['#e15759' if val < 0 else '#59a14f' for val in summary_df['Operating_Profit_Gap']]
    fig_gap = go.Figure()
    fig_gap.add_trace(go.Bar(x=summary_df['Month'], y=summary_df['Operating_Profit_Gap'], marker_color=gap_colors, name='실제-모델'))
    fig_gap.add_hline(y=0, line=dict(color='#6b6b6b', width=1))
    fig_gap.update_layout(title='실제 vs. 모델 영업이익 차이', height=CHART_HEIGHT, yaxis=dict(title='차이 (실제 - 모델)'))

    fig_cm = go.Figure()
    fig_cm.add_trace(go.Scatter(x=summary_df['Month'], y=summary_df['CM_Ratio'], name='공헌이익률', mode='lines+markers', yaxis='y1'))
    fig_cm.add_trace(go.Scatter(x=summary_df['Month'], y=summary_df['Fixed_Cost_Coverage'], name='고정비 커버리지', mode='lines+markers', yaxis='y2'))
    fig_cm.update_layout(title='월별 공헌이익률 & 고정비 커버리지', height=CHART_HEIGHT, yaxis=dict(title='공헌이익률', tickformat='.0%'), yaxis2=dict(title='고정비 커버리지', overlaying='y', side='right'))

    if not segment_df.empty:
        fig2 = px.bar(segment_df, x='Segment', y='CM_Ratio', title='사업부별 공헌이익률', labels={'Segment': '사업부', 'CM_Ratio': '공헌이익률'}, text='CM_Ratio', color='Segment', height=CHART_HEIGHT)
        fig2.update_traces(texttemplate='%{text:.1%}', textposition='outside')
        fig2.update_yaxes(tickformat='.0%')
    else:
        fig2 = go.Figure()
        fig2.add_annotation(text='사업부 데이터를 찾을 수 없습니다.', showarrow=False)
        fig2.update_layout(height=CHART_HEIGHT)

    fig3 = go.Figure()
    total_s = summary_df['Sales'].sum()
    total_vc = summary_df['Variable_Costs'].sum()
    total_cm = summary_df['Contribution_Margin'].sum()
    total_fmc = summary_df['Fixed_Mfg_Costs'].sum()
    total_sga = summary_df['SG&A'].sum()
    total_op = summary_df['Model_Operating_Profit'].sum()
    node_labels = ["매출", "공헌이익", "영업이익(모델)", "변동원가", "고정 제조원가", "판관비"]
    node_x = [0.0, 0.4, 0.9, 0.3, 0.6, 0.6]
    node_y = [0.5, 0.5, 0.5, 0.2, 0.3, 0.7]
    fig3.add_trace(go.Sankey(
        arrangement="snap",
        node={"label": node_labels, "x": node_x, "y": node_y, 'pad': 15, 'thickness': 20},
        link={"source": [0, 0, 1, 1, 1], "target": [1, 3, 2, 4, 5], "value": [total_cm, total_vc, total_op, total_fmc, total_sga]},
        visible=True
    ))
    string_months = summary_df['Month'].tolist()
    for i, month_ts in enumerate(summary_df.index):
        s_val, vc_val, cm_val, fmc_val, sga_val, op_val = summary_df.loc[month_ts, ['Sales', 'Variable_Costs', 'Contribution_Margin', 'Fixed_Mfg_Costs', 'SG&A', 'Model_Operating_Profit']]
        fig3.add_trace(go.Sankey(
            arrangement="snap",
            node={"label": node_labels, "x": node_x, "y": node_y, 'pad': 15, 'thickness': 20},
            link={"source": [0, 0, 1, 1, 1], "target": [1, 3, 2, 4, 5], "value": [cm_val, vc_val, op_val, fmc_val, sga_val]},
            visible=False
        ))
    buttons = []
    visibility_total = [False] * (len(string_months) + 1)
    visibility_total[0] = True
    buttons.append(dict(label='전체 (모델)', method='update', args=[{'visible': visibility_total}, {'title': '원가 흐름 분석 (모델 기준)'}]))
    for i, month_str in enumerate(string_months):
        vis = [False] * (len(string_months) + 1)
        vis[i + 1] = True
        buttons.append(dict(label=month_str, method='update', args=[{'visible': vis}, {'title': f'원가 흐름 분석 ({month_str})'}]))
    fig3.update_layout(updatemenus=[dict(active=0, buttons=buttons)], title='원가 흐름 분석 (모델 기준)', height=CHART_HEIGHT + 50, margin=dict(l=20, r=20, t=40, b=20))

    def fmt_currency(value):
        if value is None or pd.isna(value):
            return '-'
        if not np.isfinite(value):
            return '∞'
        return f"{value / CURRENCY_UNIT_DIVISOR:.2f}{CURRENCY_LABEL}"

    def fmt_percent(value):
        if value is None or pd.isna(value):
            return '-'
        return f"{value * 100:.1f}%"

    def fmt_currency_kpi(value, decimals=2):
        if value is None or pd.isna(value):
            return '-'
        if not np.isfinite(value):
            return '∞'
        return f"{value / CURRENCY_UNIT_DIVISOR:.{decimals}f}만"

    def fmt_currency_delta(value):
        if value is None or pd.isna(value) or not np.isfinite(value):
            return '-'
        sign = '+' if value > 0 else ''
        return f"{sign}{value / CURRENCY_UNIT_DIVISOR:.2f}{CURRENCY_LABEL}"

    if deficit_df.empty:
        deficit_table_html = '<p>실제 영업이익 적자 월이 없습니다.</p>'
    else:
        deficit_display = deficit_df.copy()
        deficit_display = deficit_display.rename(columns={'Month': '월', 'Actual_Operating_Profit': '실제 영업이익', 'Model_Operating_Profit': '모델 영업이익'})
        deficit_display['실제 영업이익'] = deficit_display['실제 영업이익'].apply(fmt_currency)
        deficit_display['모델 영업이익'] = deficit_display['모델 영업이익'].apply(fmt_currency)
        deficit_table_html = deficit_display.to_html(index=False, classes='data-table')

    if segment_df.empty:
        segment_table_html = '<p>사업부별 수익성 데이터가 부족합니다.</p>'
        highest_cm_segment = 'N/A'
    else:
        segment_display = segment_df.rename(columns={'Segment': '사업부', 'Sales': '매출', 'Contribution_Margin': '공헌이익', 'CM_Ratio': '공헌이익률'})
        segment_display['매출'] = segment_display['매출'].apply(fmt_currency)
        segment_display['공헌이익'] = segment_display['공헌이익'].apply(fmt_currency)
        segment_display['공헌이익률'] = segment_display['공헌이익률'].apply(fmt_percent)
        segment_table_html = segment_display.to_html(index=False, classes='data-table')
        highest_cm_segment = segment_df.iloc[0]['Segment']

    scenario_display = scenario_df.copy()
    scenario_display['공헌이익률'] = scenario_display['공헌이익률'].apply(fmt_percent)
    scenario_display['월 고정비'] = scenario_display['월 고정비'].apply(fmt_currency)
    scenario_display['BEP'] = scenario_display['BEP'].apply(lambda x: '∞' if not np.isfinite(x) else fmt_currency(x))
    scenario_table_html = scenario_display.to_html(index=False, classes='data-table')

    def format_month_label(month_value):
        try:
            dt = pd.to_datetime(month_value)
            return f"{dt.year}년 {dt.month}월"
        except Exception:
            return str(month_value)

    actual_std = summary_df['Actual_Operating_Profit'].std()
    avg_gap = summary_df['Operating_Profit_Gap'].mean()
    max_gap_idx = summary_df['Operating_Profit_Gap'].abs().idxmax()
    max_gap_month = summary_df.loc[max_gap_idx, 'Month']
    max_gap_value = summary_df.loc[max_gap_idx, 'Operating_Profit_Gap']
    negative_months = summary_df.loc[summary_df['Actual_Operating_Profit'] < 0, 'Month'].tolist()
    flagged_months = summary_df.loc[summary_df['Gap_Flag'], 'Month'].tolist()
    avg_gap_abs = abs(avg_gap)
    max_gap_abs = abs(max_gap_value)
    max_gap_month_label = format_month_label(max_gap_month)
    negative_months_labels = [format_month_label(m) for m in negative_months]
    flagged_months_labels = [format_month_label(m) for m in flagged_months]
    flagged_df = summary_df.loc[summary_df['Gap_Flag'], ['Month', 'Operating_Profit_Gap']]
    flagged_positive_labels = [format_month_label(m) for m in flagged_df.loc[flagged_df['Operating_Profit_Gap'] > 0, 'Month']]
    flagged_negative_labels = [format_month_label(m) for m in flagged_df.loc[flagged_df['Operating_Profit_Gap'] < 0, 'Month']]
    avg_gap_direction = '실제 > 모델' if avg_gap > 0 else '실제 < 모델'
    max_gap_direction = '실제 > 모델 (모델 과소 추정)' if max_gap_value > 0 else '실제 < 모델 (모델 과대 추정)'

    avg_sales_kpi = fmt_currency_kpi(avg_sales, 2)
    deficit_kpi = f"{len(negative_months)}개월"
    max_gap_kpi_value = fmt_currency_kpi(max_gap_abs, 2)
    bep_kpi = fmt_currency_kpi(bep_sales, 2)

    exec_summary = f"""
        <div class="summary-intro">
            <p><strong>보고 목적</strong> ─ 월별 손익 데이터를 기반으로 겉보기 매출 성장과 실제 수익성 간 괴리를 구조적으로 진단하고, 손익 안정화를 위한 레버리지를 제시합니다.</p>
        </div>
        <div class="kpi-grid">
            <div class="kpi-card">
                <div class="kpi-label">평균 매출</div>
                <div class="kpi-value">{avg_sales_kpi}</div>
                <div class="kpi-sub">안정적 매출 규모</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">적자 발생 월</div>
                <div class="kpi-value">{deficit_kpi}</div>
                <div class="kpi-sub">매출 대비 손익 변동 위험</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">최대 손익 괴리 (실제 vs. 모델추정)</div>
                <div class="kpi-value">{max_gap_kpi_value}</div>
                <div class="kpi-sub">{max_gap_month_label}</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">현재 BEP</div>
                <div class="kpi-value">{bep_kpi}</div>
                <div class="kpi-sub">Run-rate 기준 손익분기점</div>
            </div>
        </div>
        <p class="summary-conclusion">매출은 안정적이지만 손익 구조의 변동성이 크기 때문에 “벌수록 안정적인 회사”가 되기 위한 구조 개선이 선행되어야 합니다.</p>
        <p class="summary-footnote"><em>이후 섹션에서는 손익 변동 원인, 사업부별 수익 구조, BEP 레버리지를 순차적으로 분석합니다.</em></p>
    """

    negative_months_text = ', '.join(negative_months_labels) if negative_months_labels else '없음'
    flagged_months_text = ', '.join(flagged_months_labels) if flagged_months_labels else '없음'
    flagged_positive_text = ', '.join(flagged_positive_labels) if flagged_positive_labels else '해당 없음'
    flagged_negative_text = ', '.join(flagged_negative_labels) if flagged_negative_labels else '해당 없음'
    flagged_count = len(flagged_months_labels)

    summary_table_rows = [
        ('평균 손익 괴리', f"+{fmt_currency_kpi(avg_gap_abs)}", avg_gap_direction, '모델이 보수적으로 계산됨'),
        ('최대 손익 괴리', f"{fmt_currency_kpi(max_gap_abs)} ({max_gap_month_label})", max_gap_direction, '일회성 영향에 취약'),
        ('실제 영업적자 발생 월', f"{len(negative_months_labels)}개월", '실제 < 0', '구조적 불안 존재'),
        ('손익 괴리 경보 월', f"{flagged_count}개월", '± 반복', '월별 관리 미흡')
    ]
    summary_table_html = "<table class='summary-table'><thead><tr><th>지표</th><th>결과</th><th>방향</th><th>의미</th></tr></thead><tbody>"
    for row in summary_table_rows:
        summary_table_html += f"<tr><td>{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td><td>{row[3]}</td></tr>"
    summary_table_html += "</tbody></table>"

    metric_cards_data = [
        ('🟢', f"평균 손익 괴리 {fmt_currency(avg_gap_abs)}", "모델은 판관비·비경상 항목을 보수적으로 반영하여 실제보다 낮게 계산되는 경향이 있습니다."),
        ('🔴', f"최대 괴리 {fmt_currency(max_gap_abs)} ({max_gap_month_label})", "일회성 수익/비용 영향으로 모델 기준만 보면 실적을 과소 또는 과대평가할 위험이 있습니다."),
        ('🟠', f"실제 영업적자 {negative_months_text}", "매출 규모와 무관하게 손익이 음(-)으로 전환되는 달이 반복되어 구조적 안정성이 확보되지 않았습니다."),
        ('🟡', f"손익 괴리 경보 {flagged_count}개월", "손익 패턴이 예상과 다르게 ±로 반복되며, 판관비·비경상 항목 점검이 필요합니다.")
    ]
    metric_cards_html = "<div class='metric-cards'>"
    for icon, title, desc in metric_cards_data:
        metric_cards_html += f"<div class='metric-card'><div class='metric-icon'>{icon}</div><div><strong>{title}</strong><p>{desc}</p></div></div>"
    metric_cards_html += "</div>"

    if not flagged_df.empty:
        gap_groups = {}
        for idx in flagged_df.index:
            gap_groups.setdefault(idx.year, []).append(idx.month)
        gap_pattern_lines = []
        for year in sorted(gap_groups):
            months = ' · '.join(f'{m}월' for m in sorted(gap_groups[year]))
            gap_pattern_lines.append(f"{year}년: {months}")
        gap_pattern_html = "<div class='gap-pattern'><strong>연도별 Gap Alert 분포</strong><p>" + "<br/>".join(gap_pattern_lines) + "</p><p>→ 특정 월이 아니라 연중 반복되는 구조적 문제입니다.</p></div>"

        sorted_flags = flagged_df.copy()
        sorted_flags['abs_gap'] = sorted_flags['Operating_Profit_Gap'].abs()
        sorted_flags = sorted_flags.sort_values('abs_gap', ascending=False)
        high_idx = sorted_flags.head(2).index
        medium_idx = sorted_flags.iloc[2:5].index
        watch_idx = sorted_flags.iloc[5:].index

        def idx_list_to_labels(idxs):
            if len(idxs) == 0:
                return '없음'
            return ', '.join(format_month_label(summary_df.loc[idx, 'Month']) for idx in idxs)

        gap_risk_html = f"""
            <div class='gap-risk'>
                <p>🟥 High Risk: {idx_list_to_labels(high_idx)}</p>
                <p>🟧 Medium: {idx_list_to_labels(medium_idx)}</p>
                <p>🟨 Watch: {idx_list_to_labels(watch_idx)}</p>
            </div>
        """
    else:
        gap_pattern_html = "<div class='gap-pattern'><strong>연도별 Gap Alert 분포</strong><p>괴리가 기준치를 초과한 월이 없습니다.</p></div>"
        gap_risk_html = ""

    ceo_summary_html = f"<p class='ceo-summary'>CEO 관점 요약 → 평균 수치만 보면 문제가 없어 보이지만, 실제로는 월별 손익이 ±{fmt_currency(max_gap_abs)} 이상 흔들리고 있어 비용 구조가 결과 중심으로 운영되고 있음을 의미합니다.</p>"

    validation_html = f"""
        <div class="data-card">
            <h3>모델 손익 신뢰도 검증 및 괴리 분석</h3>
            {summary_table_html}
            {metric_cards_html}
            {gap_pattern_html}
            {gap_risk_html}
            {ceo_summary_html}
        </div>
    """

    action_plan_html = f"""
        <div class="action-plan">
            <ol>
                <li><strong>고수익 사업 집중:</strong> 공헌이익률이 가장 높은 사업부({highest_cm_segment})에 자원을 우선 배분하고 저수익 사업부는 원가 구조를 재설계합니다.</li>
                <li><strong>손익 괴리 해소:</strong> 괴리 경보 월({', '.join(flagged_months) if flagged_months else '없음'})의 SG&A 흐름을 원장 기준으로 재정리하고 보고서에는 실제/모델 값을 항상 병기합니다.</li>
                <li><strong>BEP 레버리지 실행:</strong> 변동비 5%p 개선 및 고정비 5% 절감을 병행하여 BEP를 {fmt_currency(combined_bep)}까지 낮추고, KPI로 공헌이익률과 고정비 커버리지를 도입합니다.</li>
            </ol>
        </div>
    """

    avg_variable_costs = var_costs.mean()
    avg_contribution = contribution_margin.mean()
    avg_core_profit = core_operating_profit.mean()
    avg_run_rate_profit = run_rate_operating_profit.mean()
    avg_reported_profit = reported_operating_profit.mean()
    avg_actual_profit = actual_operating_profit.mean()

    layered_rows = [
        ('매출', fmt_currency(avg_sales), '월평균 매출'),
        ('변동비', fmt_currency(avg_variable_costs), 'TAG 변동비'),
        ('공헌이익', fmt_currency(avg_contribution), '매출 − 변동비'),
        ('Core Fixed', fmt_currency(avg_core_fixed_costs), '생존을 위한 필수 고정비'),
        ('Core Operating Profit', fmt_currency(avg_core_profit), '공헌이익 − Core Fixed'),
        ('Semi Fixed', fmt_currency(avg_semi_fixed_costs), '운영상 필수·준고정비'),
        ('Run-rate Operating Profit', fmt_currency(avg_run_rate_profit), '현 구조 기준 모델 영업이익'),
        ('Discretionary', fmt_currency(avg_discretionary_costs), '일회성/선택 비용(+)/수익(-)'),
        ('모델 영업이익(Reported)', fmt_currency(avg_reported_profit), 'Run-rate ± Discretionary'),
        ('실제 영업이익', fmt_currency(avg_actual_profit), '회계 기준 손익')
    ]
    layered_table_html = "<table class='summary-table'><thead><tr><th>지표</th><th>월 평균</th><th>설명</th></tr></thead><tbody>"
    for title, value, desc in layered_rows:
        layered_table_html += f"<tr><td>{title}</td><td>{value}</td><td>{desc}</td></tr>"
    layered_table_html += "</tbody></table>"

    insight_candidates = summary_df[(summary_df['Actual_Operating_Profit'] > 0) & (summary_df['Model_Operating_Profit'] < 0)]
    if insight_candidates.empty:
        insight_candidates = summary_df.sort_values('Operating_Profit_Gap', ascending=False).head(2)
    else:
        insight_candidates = insight_candidates.sort_values('Operating_Profit_Gap', ascending=False).head(3)
    if not insight_candidates.empty:
        insight_items = []
        for idx, row in insight_candidates.iterrows():
            month_label = format_month_label(row['Month'])
            gap_val = fmt_currency_delta(row['Operating_Profit_Gap'])
            semi_delta = fmt_currency_delta(row['Semi_Fixed_Costs'] - avg_semi_fixed_costs)
            disc_delta = fmt_currency_delta(row['Discretionary_Costs'] - avg_discretionary_costs)
            insight_items.append(f"<li><strong>{month_label}</strong>: 실제-모델 {gap_val} (Semi {semi_delta} vs 평균, Discretionary {disc_delta} vs 평균)</li>")
        layer_insights_html = "<ul class='insight-list'>" + ''.join(insight_items) + "</ul>"
    else:
        layer_insights_html = "<p>모델과 실제의 괴리가 기준 이상으로 확대된 월이 없습니다.</p>"

    bep_rows = [
        ('Core BEP (생존선)', fmt_currency(avg_core_fixed_costs), fmt_currency(core_bep), '필수 고정비만 커버'),
        ('Run-rate BEP (운영상)', fmt_currency(avg_total_fixed_costs), fmt_currency(run_rate_bep), 'Core + Semi를 모두 반영'),
        ('Reported BEP (재무 관점)', fmt_currency(avg_core_fixed_costs + avg_semi_fixed_costs + avg_discretionary_costs), fmt_currency(reported_bep), 'Discretionary를 포함한 회계 접근')
    ]
    bep_table_html = "<table class='summary-table'><thead><tr><th>BEP 구분</th><th>월 기준비용</th><th>필요 매출</th><th>설명</th></tr></thead><tbody>"
    for name, cost_val, bep_val, desc in bep_rows:
        bep_table_html += f"<tr><td>{name}</td><td>{cost_val}</td><td>{bep_val}</td><td>{desc}</td></tr>"
    bep_table_html += "</tbody></table>"

    runrate_gap = run_rate_bep - core_bep if np.isfinite(run_rate_bep) and np.isfinite(core_bep) else np.nan
    reported_gap = reported_bep - run_rate_bep if np.isfinite(reported_bep) and np.isfinite(run_rate_bep) else np.nan
    core_vs_runrate_text = f"Core BEP {fmt_currency(core_bep)} → Run-rate BEP {fmt_currency(run_rate_bep)} (Δ {fmt_currency_delta(runrate_gap)}) → Reported BEP {fmt_currency(reported_bep)} (Δ {fmt_currency_delta(reported_gap)}). 과거 600만대 BEP 추정치는 Core BEP와 동일한 범주이며, Semi Fixed와 Discretionary를 단계적으로 반영할수록 현실적인 기준선을 확보할 수 있습니다."
    layered_section_html = f"""
        <div class="data-card">
            <h3>TAG 기반 손익 구조 재구성</h3>
            <p>변동비 · Core Fixed · Semi Fixed · Discretionary 태그를 적용해 손익을 세 단계로 재작성했습니다. 이를 통해 영업이익 변동이 구조 문제인지, 운영 효율인지, 일회성인지 분리해 해석할 수 있습니다.</p>
            {layered_table_html}
            <div class="insight-callout">
                <strong>월별 괴리 해석</strong>
                {layer_insights_html}
            </div>
            <h4>BEP 다층 구조</h4>
            {bep_table_html}
            <p class="ceo-summary">{core_vs_runrate_text}</p>
        </div>
    """

    model_definition_html = """
        <div class="definition-box">
            <h3>모델 영업이익 정의 (TAG 기반)</h3>
            <p>FS 시트의 TAG(변동비 / Core Fixed / Semi Fixed / Discretionary)를 적용하여 손익을 구조적으로 재작성했습니다.</p>
            <ol>
                <li><strong>Contribution</strong> = 매출 − TAG 변동비</li>
                <li><strong>Core Operating Profit</strong> = Contribution − Core Fixed</li>
                <li><strong>Run-rate Operating Profit</strong> = Core Operating − Semi Fixed (본 보고서의 “모델 영업이익”)</li>
                <li><strong>모델 Reported Profit</strong> = Run-rate ± Discretionary (비경상/선택 항목)</li>
            </ol>
            <p>실제 영업이익(회계)은 Discretionary 및 회계 조정이 모두 반영된 값이므로, 두 값을 병기하여 신뢰도를 확인합니다.</p>
        </div>
    """

    html = f"""
    <html>
        <head>
            <meta charset="UTF-8" />
            <title>CEO 재무 분석 보고서 (v4)</title>
            <style>
                body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; margin: 2.5rem; background-color: #f8f9fa; color: #212529; }}
                h1, h2, h3 {{ color: #343a40; border-bottom: 1px solid #dee2e6; padding-bottom: 0.5rem; }}
                .container {{ max-width: 1100px; margin: auto; }}
                .chart {{ margin-bottom: 2rem; border: 1px solid #dee2e6; padding: 1.5rem; border-radius: 8px; background-color: #fff; box-shadow: 0 4px 6px rgba(0,0,0,0.05); }}
                .summary {{ background-color: #e9ecef; border: 1px solid #dee2e6; padding: 1.5rem; border-left: 5px solid #0d6efd; border-radius: 8px; margin-bottom: 1.5rem; }}
                .data-card {{ background-color: #fff; border: 1px solid #dee2e6; padding: 1rem 1.5rem; border-radius: 8px; box-shadow: 0 3px 4px rgba(0,0,0,0.05); margin-bottom: 2rem; }}
                .data-card ul {{ margin: 0; padding-left: 1.2rem; }}
                .data-table {{ width: 100%; border-collapse: collapse; margin-bottom: 1.5rem; font-size: 0.95rem; }}
                .data-table th, .data-table td {{ border: 1px solid #dee2e6; padding: 8px; text-align: left; }}
                .data-table th {{ background-color: #f2f2f2; }}
                .action-plan {{ background-color: #fff; border: 1px solid #dee2e6; padding: 1.5rem; border-left: 5px solid #198754; border-radius: 8px; margin-top: 1.5rem; }}
                .summary-intro {{ margin-bottom: 1rem; }}
                .kpi-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 1rem; }}
                .kpi-card {{ background: linear-gradient(135deg, #f8f9fe, #eef2ff); border: 1px solid #dfe4ff; border-radius: 12px; padding: 1rem; box-shadow: 0 10px 15px rgba(13,110,253,0.08); }}
                .kpi-label {{ font-size: 0.9rem; color: #6c757d; margin-bottom: 0.2rem; }}
                .kpi-value {{ font-size: 1.6rem; font-weight: 700; color: #0d6efd; }}
                .kpi-sub {{ font-size: 0.85rem; color: #848c94; }}
                .summary-conclusion {{ margin-top: 1rem; font-weight: 600; color: #495057; }}
                .summary-footnote {{ margin-top: 0.5rem; color: #5c636a; }}
                .definition-box {{ background-color: #fff; border: 1px solid #dee2e6; border-radius: 10px; padding: 1.2rem; box-shadow: 0 4px 10px rgba(0,0,0,0.04); margin-bottom: 2rem; }}
                .definition-box ul, .definition-box ol {{ padding-left: 1.2rem; margin: 0.5rem 0 0 0; }}
                .summary-table {{ width: 100%; border-collapse: collapse; margin-bottom: 1rem; }}
                .summary-table th, .summary-table td {{ border: 1px solid #dee2e6; padding: 8px; text-align: left; font-size: 0.9rem; }}
                .summary-table th {{ background-color: #e9ecef; }}
                .metric-block {{ margin-bottom: 1rem; background-color: #f8f9fa; border-left: 4px solid #0d6efd; padding: 0.75rem 1rem; border-radius: 6px; }}
                .metric-block h4 {{ margin-bottom: 0.3rem; font-size: 1rem; }}
                .metric-block p {{ margin: 0.25rem 0; }}
                .metric-cards {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.8rem; margin-bottom: 1.2rem; }}
                .metric-card {{ display: flex; align-items: flex-start; background-color: #fff; border: 1px solid #dee2e6; border-radius: 8px; padding: 0.8rem; box-shadow: 0 4px 6px rgba(0,0,0,0.04); }}
                .metric-icon {{ font-size: 1.5rem; margin-right: 0.6rem; }}
                .gap-pattern, .gap-risk {{ background-color: #f8f9fa; border-radius: 8px; padding: 0.8rem 1rem; margin-bottom: 0.8rem; }}
                .gap-risk p {{ margin: 0.2rem 0; }}
                .ceo-summary {{ margin-top: 1rem; font-weight: 600; color: #343a40; }}
                .insight-callout {{ background-color: #f8f9fa; border: 1px dashed #adb5bd; border-radius: 8px; padding: 0.8rem 1rem; margin: 1rem 0; }}
                .insight-list {{ margin: 0.4rem 0 0 1.2rem; }}
                .insight-list li {{ margin-bottom: 0.2rem; }}
            </style>
        </head>
        <body>
            <div class="container">
                <h1>CEO 재무 분석 및 개선 보고서 (v4)</h1>
                <div class="summary"><h2>Executive Summary</h2>{exec_summary}</div>
                {model_definition_html}
                {validation_html}
                {layered_section_html}

                <h2>1. 현황 요약: 겉보기 성과 vs 실제 수익성</h2>
                <div class="chart"><h3>월별 매출 vs. 영업이익 (실제/모델)</h3>{fig_perf.to_html(full_html=False, include_plotlyjs=True)}</div>
                <div class="chart"><h3>실제 vs. 모델 영업이익 차이</h3>{fig_gap.to_html(full_html=False, include_plotlyjs=False)}</div>
                <div class="chart"><h3>적자 발생 월 (실제 영업이익 기준)</h3>{deficit_table_html}</div>

                <h2>2. 특이점 분석 ①: 손익 구조의 불안정성</h2>
                <div class="chart"><h3>공헌이익률 & 고정비 커버리지</h3>{fig_cm.to_html(full_html=False, include_plotlyjs=False)}</div>
                <div class="chart"><h3>원가 흐름 분석 (모델 기준)</h3>{fig3.to_html(full_html=False, include_plotlyjs=False)}</div>

                <h2>3. 특이점 분석 ②: 사업부별 수익 구조 왜곡</h2>
                <div class="chart">{fig2.to_html(full_html=False, include_plotlyjs=False)}</div>
                <div class="chart"><h3>사업부별 공헌이익 요약</h3>{segment_table_html}</div>

                <h2>4. 손익분기점 및 시나리오 분석</h2>
                <div class="chart"><h3>BEP 및 개선 시나리오</h3>{scenario_table_html}</div>

                <h2>5. Action Plan</h2>
                {action_plan_html}
            </div>
        </body>
    </html>
    """

    return html


if __name__ == '__main__':
    df, tag_map = clean_and_load_data()
    if df is not None:
        report_html_v4 = analyze_and_generate_report(df, tag_map)
        with open('report_v1.html', 'w', encoding='utf-8') as f:
            f.write(report_html_v4)
        print("report_v1.html has been generated successfully.")
    else:
        print("Failed to generate report due to data loading error.")
