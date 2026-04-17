from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

import datetime as _dt

import numpy as np
import pandas as pd


@dataclass(frozen=True)
class ValidationResult:
    ok: bool
    errors: list[str]
    warnings: list[str]
    info: dict[str, object]


def load_report_df(
    *,
    path: str = "summary.xlsx",
    sheet_name: str = "report",
    usecols: str = "A:Y",
    nrows: int = 59,
) -> pd.DataFrame:
    df = pd.read_excel(path, sheet_name=sheet_name, usecols=usecols, nrows=nrows)
    df = df.rename(columns={df.columns[0]: "account"}).set_index("account")
    df.index = df.index.astype(str).str.strip()
    if "TAG" in df.columns:
        df["TAG"] = df["TAG"].astype(str).str.strip()
        df.loc[df["TAG"].isin(["nan", "None", "NaN"]), "TAG"] = np.nan
    return df


def normalize_month_columns(df: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    def _to_yyyy_mm(value: object) -> str | None:
        if isinstance(value, (pd.Timestamp, _dt.datetime, _dt.date, np.datetime64)):
            return pd.to_datetime(value).strftime("%Y-%m")
        if isinstance(value, str):
            s = value.strip()
            try:
                return pd.to_datetime(s).strftime("%Y-%m")
            except Exception:
                return None
        return None

    month_cols: list[str] = []
    rename: dict[object, str] = {}
    for col in df.columns:
        if col == "TAG":
            continue
        as_month = _to_yyyy_mm(col)
        if as_month is not None:
            rename[col] = as_month
            month_cols.append(as_month)

    out = df.rename(columns=rename).copy()
    month_cols = sorted(set(month_cols))
    return out, month_cols


def coerce_month_values(
    df: pd.DataFrame,
    months: Iterable[str],
    *,
    dash_as_zero: bool = True,
    fillna: float | None = 0.0,
) -> tuple[pd.DataFrame, dict[str, int]]:
    months = list(months)
    out = df.copy()
    before_na = int(out[months].isna().sum().sum())

    cleaned = out[months]
    if dash_as_zero:
        cleaned = cleaned.replace("-", 0)
    cleaned = cleaned.replace({",": ""}, regex=True)
    cleaned = cleaned.apply(pd.to_numeric, errors="coerce")

    after_coerce_na = int(cleaned.isna().sum().sum())
    if fillna is not None:
        cleaned = cleaned.fillna(fillna)

    out[months] = cleaned
    return out, {
        "na_before": before_na,
        "na_after_coerce": after_coerce_na,
        "na_filled": 0 if fillna is None else after_coerce_na,
    }


def dedupe_accounts(
    df: pd.DataFrame,
    months: Iterable[str],
    *,
    tag_col: str = "TAG",
    mixed_tag_value: str = "혼합",
) -> pd.DataFrame:
    months = list(months)
    if not df.index.duplicated().any():
        return df

    grouped_numeric = df[months].groupby(level=0).sum()

    if tag_col in df.columns:
        tags = (
            df[tag_col]
            .groupby(level=0)
            .agg(lambda s: s.dropna().unique().tolist())
        )
        tag_out = tags.apply(lambda vals: vals[0] if len(vals) == 1 else mixed_tag_value)
        out = grouped_numeric.join(tag_out.rename(tag_col), how="left")
    else:
        out = grouped_numeric

    # Preserve original column order: TAG last (if present)
    if tag_col in out.columns:
        out = out[[c for c in months] + [tag_col]]
    return out


def expected_months(start_yyyy_mm: str, end_yyyy_mm: str) -> list[str]:
    start = pd.to_datetime(start_yyyy_mm).to_period("M")
    end = pd.to_datetime(end_yyyy_mm).to_period("M")
    if end < start:
        raise ValueError("end_yyyy_mm must be >= start_yyyy_mm")
    periods = pd.period_range(start, end, freq="M")
    return [p.strftime("%Y-%m") for p in periods]


def build_ts_df(
    df: pd.DataFrame,
    months: list[str],
    *,
    sales_account: str = "월매출액",
    tag_var: str = "변동비",
    tag_fixed_core: str = "핵심고정비",
    tag_fixed_semi: str = "준고정비",
) -> pd.DataFrame:
    idx = pd.to_datetime(months)
    var_cost = df[df.get("TAG").eq(tag_var)][months].sum()
    fixed_cost = (
        df[df.get("TAG").eq(tag_fixed_core)][months].sum()
        + df[df.get("TAG").eq(tag_fixed_semi)][months].sum()
    )
    sales = df.loc[sales_account, months]

    ts_df = pd.DataFrame(
        {"매출": sales.values, "변동비": var_cost.values, "고정비": fixed_cost.values},
        index=idx,
    )
    ts_df["공헌이익"] = ts_df["매출"] - ts_df["변동비"]
    ts_df["운영이익"] = ts_df["공헌이익"] - ts_df["고정비"]
    ts_df["변동비율"] = ts_df["변동비"] / ts_df["매출"]
    ts_df["공헌이익률"] = ts_df["공헌이익"] / ts_df["매출"]
    ts_df["운영이익률"] = ts_df["운영이익"] / ts_df["매출"]
    return ts_df


def validate_report_df(
    df: pd.DataFrame,
    months: list[str],
    *,
    start_yyyy_mm: str = "2024-01",
    end_yyyy_mm: str = "2025-11",
    required_accounts: Iterable[str] = ("월매출액",),
    allowed_tags: Iterable[str] = ("변동비", "핵심고정비", "준고정비", "재고", "계산치"),
    must_var_cost_accounts: Iterable[str] = ("외주생산 매출원가", "전력비 (변동분)"),
) -> ValidationResult:
    errors: list[str] = []
    warnings: list[str] = []
    info: dict[str, object] = {}

    if "TAG" not in df.columns:
        errors.append("필수 컬럼 `TAG`가 없습니다.")

    # Month coverage
    exp = expected_months(start_yyyy_mm, end_yyyy_mm)
    info["expected_months_count"] = len(exp)
    info["actual_months_count"] = len(months)
    missing = [m for m in exp if m not in months]
    extra = [m for m in months if m not in exp]
    if missing:
        errors.append(f"월 컬럼 누락: {missing}")
    if extra:
        warnings.append(f"분석 범위 밖 월 컬럼 존재(무시 권장): {extra}")

    # Duplicates
    dup_idx = df.index[df.index.duplicated()].unique().tolist()
    if dup_idx:
        warnings.append(f"중복 account 발견(합산/정리 권장): {dup_idx[:20]}")

    # Required accounts
    for acc in required_accounts:
        if acc not in df.index:
            errors.append(f"필수 account 누락: `{acc}`")

    # TAG sanity (warn-only)
    if "TAG" in df.columns:
        allowed = set(allowed_tags)
        tag_series = df["TAG"]
        bad_mask = tag_series.notna() & ~tag_series.astype(str).str.strip().isin(allowed)
        bad = df.loc[bad_mask, "TAG"]
        if not bad.empty:
            warnings.append(
                "TAG에 예상 외 값이 있습니다(해당 행은 TAG 기반 집계에서 제외될 수 있음): "
                + ", ".join([f"{idx}={val}" for idx, val in bad.items()])
            )

        # Must-have var cost accounts
        var_accounts = set(df[df["TAG"].eq("변동비")].index.tolist())
        missing_var = [a for a in must_var_cost_accounts if a not in var_accounts]
        if missing_var:
            warnings.append(f"변동비 태그 누락 가능 계정: {missing_var}")

    # Basic numeric sanity (post-coercion expected)
    numeric = df[months]
    if numeric.isna().any().any():
        warnings.append("월 데이터에 NaN이 남아있습니다(0으로 대체할지, 결측으로 남길지 결정 필요).")

    # Timeseries-derived sanity
    try:
        ts_df = build_ts_df(df, months)
        info["ts_df"] = ts_df
        if (ts_df["매출"] <= 0).any():
            errors.append("매출이 0 이하인 월이 있습니다(데이터 범위/부호/누락 확인 필요).")
        if (ts_df["변동비"] < 0).any():
            warnings.append("변동비가 음수인 월이 있습니다(환입/조정인지 확인 필요).")
        if (ts_df["고정비"] < 0).any():
            warnings.append("고정비가 음수인 월이 있습니다(환입/조정인지 확인 필요).")
        if (ts_df["변동비율"] > 1.2).any():
            warnings.append("변동비율이 120% 초과인 월이 있습니다(매출/비용 매핑 확인 필요).")
        if (ts_df["공헌이익률"] < -0.5).any() or (ts_df["공헌이익률"] > 1.0).any():
            warnings.append("공헌이익률이 비정상 범위인 월이 있습니다(부호/분류 확인 필요).")
    except Exception as e:
        errors.append(f"시계열(ts_df) 구성 실패: {e}")

    return ValidationResult(ok=not errors, errors=errors, warnings=warnings, info=info)
