param(
    [Parameter(Mandatory = $true)]
    [string]$WorkbookPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.IO.Compression.FileSystem

$mainNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
$pkgNs = "http://schemas.openxmlformats.org/package/2006/relationships"
$relNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

function Get-SharedStrings {
    param($Zip)

    $strings = @()
    $entry = $Zip.Entries | Where-Object { $_.FullName -eq "xl/sharedStrings.xml" }
    if (-not $entry) {
        return $strings
    }

    $reader = [System.IO.StreamReader]::new($entry.Open())
    try {
        $xml = [xml]$reader.ReadToEnd()
    } finally {
        $reader.Dispose()
    }

    $namespaceManager = [System.Xml.XmlNamespaceManager]::new($xml.NameTable)
    $namespaceManager.AddNamespace("d", $mainNs)

    foreach ($si in $xml.SelectNodes("//d:si", $namespaceManager)) {
        $textNodes = $si.SelectNodes(".//d:t", $namespaceManager)
        $strings += (($textNodes | ForEach-Object { $_.InnerText }) -join "")
    }

    return $strings
}

function Load-XmlEntry {
    param($Zip, [string]$EntryName)

    $entry = $Zip.Entries | Where-Object { $_.FullName -eq $EntryName }
    if (-not $entry) {
        return $null
    }

    $reader = [System.IO.StreamReader]::new($entry.Open())
    try {
        return [xml]$reader.ReadToEnd()
    } finally {
        $reader.Dispose()
    }
}

function Get-ColumnIndex {
    param([string]$CellReference)

    $letters = ($CellReference -replace "[0-9]", "")
    $index = 0

    foreach ($char in $letters.ToCharArray()) {
        $index = ($index * 26) + ([int][char]$char - [int][char]'A' + 1)
    }

    return $index
}

function Get-CellValue {
    param($Cell, $SharedStrings, $NamespaceManager)

    $cellType = ""
    if ($Cell.PSObject.Properties["t"]) {
        $cellType = [string]$Cell.t
    }
    $valueNode = $Cell.SelectSingleNode("./d:v", $NamespaceManager)
    $inlineNode = $Cell.SelectSingleNode(".//d:t", $NamespaceManager)

    if ($cellType -eq "s" -and $valueNode) {
        $index = [int]$valueNode.InnerText
        if ($index -ge 0 -and $index -lt $SharedStrings.Count) {
            return $SharedStrings[$index]
        }
    }

    if ($inlineNode) {
        return $inlineNode.InnerText
    }

    if ($valueNode) {
        return $valueNode.InnerText
    }

    return ""
}

function Convert-CellMap {
    param($SheetXml, $SharedStrings)

    $namespaceManager = [System.Xml.XmlNamespaceManager]::new($SheetXml.NameTable)
    $namespaceManager.AddNamespace("d", $mainNs)
    $rowMap = @{}

    foreach ($row in $SheetXml.SelectNodes("//d:sheetData/d:row", $namespaceManager)) {
        $rowNumber = [int]$row.r
        $cellMap = @{}

        foreach ($cell in $row.SelectNodes("./d:c", $namespaceManager)) {
            $columnIndex = Get-ColumnIndex -CellReference $cell.r
            $cellMap[$columnIndex] = Get-CellValue -Cell $cell -SharedStrings $SharedStrings -NamespaceManager $namespaceManager
        }

        $rowMap[$rowNumber] = $cellMap
    }

    return $rowMap
}

function Resolve-SnapshotParts {
    param([string]$FileName)

    $matchesFound = [System.Text.RegularExpressions.Regex]::Matches(
        $FileName,
        "([0-9]{4})(0[1-9]|1[0-2])"
    )

    if ($matchesFound.Count -gt 0) {
        $lastMatch = $matchesFound[$matchesFound.Count - 1]
        return @{
            Year = [int]$lastMatch.Groups[1].Value
            Month = [int]$lastMatch.Groups[2].Value
        }
    }

    return @{
        Year = $null
        Month = $null
    }
}

function Resolve-MonthKey {
    param(
        [string]$HeaderText,
        [int]$SnapshotYear,
        [int]$SnapshotMonth
    )

    if (-not ($HeaderText -match "([0-9]{1,2})")) {
        return $null
    }

    $monthNumber = [int]$matches[1]
    $year = $SnapshotYear

    if ($SnapshotMonth -le 3 -and $monthNumber -gt $SnapshotMonth) {
        $year = $SnapshotYear - 1
    }

    return "{0}-{1}" -f $year, $monthNumber.ToString("00")
}

function Normalize-Number {
    param([string]$Value)

    if ([string]::IsNullOrWhiteSpace($Value)) {
        return $null
    }

    if ($Value -in @("-", "#DIV/0!")) {
        return $null
    }

    $clean = $Value -replace ",", ""
    $number = 0.0
    if ([double]::TryParse($clean, [ref]$number)) {
        return $number
    }

    return $null
}

function Get-RowLabel {
    param($RowValues)

    $parts = @()
    foreach ($index in 1..3) {
        if ($RowValues.ContainsKey($index)) {
            $value = [string]$RowValues[$index]
            if (-not [string]::IsNullOrWhiteSpace($value)) {
                $parts += $value.Trim()
            }
        }
    }

    return ($parts -join " ").Trim()
}

function Normalize-RowLabel {
    param([string]$RowLabel)

    if ([string]::IsNullOrWhiteSpace($RowLabel)) {
        return ""
    }

    $normalized = $RowLabel.Trim()
    $normalized = $normalized -replace "[\s,\uFF0C/\uFF08\uFF09()]", ""
    return $normalized
}

function Get-MetricInfoByLabel {
    param(
        [string]$RowLabel,
        [int]$RowNumber
    )

    $normalized = Normalize-RowLabel -RowLabel $RowLabel
    if ([string]::IsNullOrWhiteSpace($normalized)) {
        return $null
    }

    switch -regex ($normalized) {
        "^\u9500\u552e\u603b\u989d$" { return @{ key = "sales_total"; tag = "unknown" } }
        "^\u9500\u552e\u6bdb\u5229$" { return @{ key = "gross_profit_total"; tag = "unknown" } }
        "^\u5236\u9020\u6210\u672c$" { return @{ key = "manufacturing_cost"; tag = "variable" } }
        "^\u6750\u6599\u8d39$" { return @{ key = "material_cost"; tag = "variable" } }
        "^\u539f\u6750\u6599\u8d39$" { return @{ key = "raw_material_cost"; tag = "variable" } }
        "^\u526f\u6750\u6599\u8d39$" { return @{ key = "sub_material_cost"; tag = "variable" } }
        "^\u534a\u6210\u54c1$" { return @{ key = "semi_finished_goods"; tag = "variable" } }
        "^\u4eba\u5de5\u8d39$" { return @{ key = "labor_cost"; tag = "semi_fixed" } }
        "^\u6b63\u5f0f\u5458\u5de5$" { return @{ key = "regular_employee_cost"; tag = "core_fixed" } }
        "^\u5c0f\u65f6\u5de5$" { return @{ key = "hourly_labor_cost"; tag = "variable" } }
        "^\u5236\u9020\u8d39\u7528$" { return @{ key = "manufacturing_overhead"; tag = "semi_fixed" } }
        "^\u4fee\u7406\u6d88\u8017\u8d39\u7528$" { return @{ key = "repair_consumables"; tag = "semi_fixed" } }
        "^\u6298\u65e7\u8d39$" { return @{ key = "depreciation"; tag = "core_fixed" } }
        "^\u5916\u90e8\u52a0\u5de5\u8d39$" { return @{ key = "outsourced_processing_fee"; tag = "variable" } }
        "^\u7535\u8d39$" { return @{ key = "electricity_cost"; tag = "variable" } }
        "^\u793e\u4f1a\u4fdd\u9669\u8d39$" { return @{ key = "social_insurance"; tag = "core_fixed" } }
        "^\u79df\u8d41\u8d39$" { return @{ key = "rent"; tag = "core_fixed" } }
        "^\u9500\u552e\u8d39\u7528$" { return @{ key = "selling_expense"; tag = "semi_fixed" } }
        "^\u7ba1\u7406\u8d22\u52a1\u8d39\u7528$" { return @{ key = "admin_finance_expense"; tag = "semi_fixed" } }
        "^\u5de5\u8d44$" { return @{ key = "salary"; tag = "semi_fixed" } }
        "^\u529e\u516c\u8d39$" { return @{ key = "office_expense"; tag = "semi_fixed" } }
        "^\u4e1a\u52a1\u62db\u5f85\u8d39$" { return @{ key = "entertainment_expense"; tag = "semi_fixed" } }
        "^\u8f66\u8d39$" { return @{ key = "vehicle_expense"; tag = "semi_fixed" } }
        "^\u94f6\u884c\u5229\u606f\u7b49$" { return @{ key = "bank_interest"; tag = "semi_fixed" } }
        "^\u9500\u552e\u5229\u6da6$" { return @{ key = "sales_profit"; tag = "unknown" } }
        "^\u5176\u4ed6\u4e1a\u52a1\u6536\u5165\u8425\u4e1a\u5916\u6536\u5165$" { return @{ key = "other_income"; tag = "discretionary" } }
        "^\u5176\u4ed6\u4e1a\u52a1\u652f\u51fa\u8425\u4e1a\u5916\u652f\u51fa$" { return @{ key = "other_expense"; tag = "discretionary" } }
        "^\u5229\u6da6\u603b\u989d$" { return @{ key = "profit_before_tax"; tag = "unknown" } }
        "^\u798f\u5229\u8d39$" {
            if ($RowNumber -le 33) {
                return @{ key = "plant_welfare"; tag = "core_fixed" }
            }

            return @{ key = "welfare"; tag = "semi_fixed" }
        }
        "^\u5176\u4ed6$" {
            if ($RowNumber -le 34) {
                return @{ key = "other_mfg"; tag = "semi_fixed" }
            }

            return @{ key = "other_sga"; tag = "semi_fixed" }
        }
        default { return $null }
    }
}

function Get-MetricKeyByRow {
    param([int]$RowNumber)

    switch ($RowNumber) {
        6 { return @{ key = "sales_total"; tag = "unknown" } }
        16 { return @{ key = "gross_profit_total"; tag = "unknown" } }
        18 { return @{ key = "manufacturing_cost"; tag = "variable" } }
        19 { return @{ key = "material_cost"; tag = "variable" } }
        20 { return @{ key = "raw_material_cost"; tag = "variable" } }
        21 { return @{ key = "sub_material_cost"; tag = "variable" } }
        22 { return @{ key = "semi_finished_goods"; tag = "variable" } }
        23 { return @{ key = "labor_cost"; tag = "semi_fixed" } }
        24 { return @{ key = "regular_employee_cost"; tag = "core_fixed" } }
        25 { return @{ key = "hourly_labor_cost"; tag = "variable" } }
        26 { return @{ key = "manufacturing_overhead"; tag = "semi_fixed" } }
        27 { return @{ key = "repair_consumables"; tag = "semi_fixed" } }
        28 { return @{ key = "depreciation"; tag = "core_fixed" } }
        29 { return @{ key = "outsourced_processing_fee"; tag = "variable" } }
        30 { return @{ key = "electricity_cost"; tag = "variable" } }
        31 { return @{ key = "social_insurance"; tag = "core_fixed" } }
        32 { return @{ key = "rent"; tag = "core_fixed" } }
        33 { return @{ key = "other_mfg"; tag = "semi_fixed" } }
        34 { return @{ key = "selling_expense"; tag = "semi_fixed" } }
        35 { return @{ key = "admin_finance_expense"; tag = "semi_fixed" } }
        36 { return @{ key = "salary"; tag = "semi_fixed" } }
        37 { return @{ key = "welfare"; tag = "semi_fixed" } }
        38 { return @{ key = "office_expense"; tag = "semi_fixed" } }
        39 { return @{ key = "entertainment_expense"; tag = "semi_fixed" } }
        40 { return @{ key = "vehicle_expense"; tag = "semi_fixed" } }
        41 { return @{ key = "bank_interest"; tag = "semi_fixed" } }
        42 { return @{ key = "other_sga"; tag = "semi_fixed" } }
        43 { return @{ key = "sales_profit"; tag = "unknown" } }
        44 { return @{ key = "other_income"; tag = "discretionary" } }
        45 { return @{ key = "other_expense"; tag = "discretionary" } }
        46 { return @{ key = "profit_before_tax"; tag = "unknown" } }
        default { return $null }
    }
}

function New-RawMetric {
    param(
        [string]$MetricKey,
        [string]$SourceLabel,
        $AmountValue,
        $RatioValue,
        [string]$TagClass
    )

    return [ordered]@{
        metricKey = $MetricKey
        sourceLabel = $SourceLabel
        amountValue = $AmountValue
        ratioValue = $RatioValue
        tagClass = $TagClass
    }
}

function Sum-Values {
    param([object[]]$Values)

    $numbers = $Values | Where-Object { $_ -ne $null }
    if ($numbers.Count -eq 0) {
        return $null
    }

    return ($numbers | Measure-Object -Sum).Sum
}

function Get-FactScore {
    param($Fact)

    $availabilityScore = 0.0
    if ($Fact.isAvailable) {
        $availabilityScore = 1000000000.0
    }

    $salesScore = 0.0
    if ($null -ne $Fact.salesTotal) {
        $salesScore = [Math]::Abs([double]$Fact.salesTotal)
    }

    return $availabilityScore + $salesScore
}

function Build-MonthFacts {
    param(
        $RowMap,
        [int]$SnapshotYear,
        [int]$SnapshotMonth
    )

    $headerRow = $RowMap[4]
    $salesRow = $RowMap[6]
    $amountColumns = @()

    foreach ($columnIndex in ($headerRow.Keys | Sort-Object)) {
        $headerValue = [string]$headerRow[$columnIndex]
        if (-not ($headerValue -match "([0-9]{1,2})")) {
            continue
        }

        if (-not $salesRow.ContainsKey($columnIndex)) {
            continue
        }

        $salesValue = Normalize-Number -Value ([string]$salesRow[$columnIndex])
        if ($salesValue -eq $null) {
            continue
        }

        $amountColumns += $columnIndex
    }

    $factByMonth = @{}

    foreach ($columnIndex in $amountColumns) {
        $monthKey = Resolve-MonthKey -HeaderText ([string]$headerRow[$columnIndex]) -SnapshotYear $SnapshotYear -SnapshotMonth $SnapshotMonth
        if (-not $monthKey) {
            continue
        }

        $metricValues = @{}
        $rawMetrics = New-Object System.Collections.Generic.List[object]

        foreach ($rowNumber in ($RowMap.Keys | Where-Object { $_ -ge 6 } | Sort-Object)) {
            if (-not $RowMap.ContainsKey($rowNumber)) {
                continue
            }

            $rowValues = $RowMap[$rowNumber]
            $rowLabel = Get-RowLabel -RowValues $rowValues
            $metricInfo = Get-MetricInfoByLabel -RowLabel $rowLabel -RowNumber $rowNumber
            if (-not $metricInfo) {
                $metricInfo = Get-MetricKeyByRow -RowNumber $rowNumber
            }
            if (-not $metricInfo) {
                continue
            }

            $amount = $null
            $ratio = $null

            if ($rowValues.ContainsKey($columnIndex)) {
                $amount = Normalize-Number -Value ([string]$rowValues[$columnIndex])
            }
            if ($rowValues.ContainsKey($columnIndex + 1)) {
                $ratio = Normalize-Number -Value ([string]$rowValues[$columnIndex + 1])
                if ($ratio -ne $null) {
                    $ratio = $ratio / 100
                }
            }

            $metricValues[$metricInfo.key] = $amount
            $rawMetrics.Add((New-RawMetric -MetricKey $metricInfo.key -SourceLabel $rowLabel -AmountValue $amount -RatioValue $ratio -TagClass $metricInfo.tag))
        }

        $sales = $metricValues["sales_total"]
        $grossProfit = $metricValues["gross_profit_total"]
        $operatingProfit = $metricValues["profit_before_tax"]

        $variableCost = Sum-Values @(
            $metricValues["raw_material_cost"],
            $metricValues["sub_material_cost"],
            $metricValues["semi_finished_goods"],
            $metricValues["hourly_labor_cost"],
            $metricValues["outsourced_processing_fee"],
            $metricValues["electricity_cost"]
        )

        $coreFixed = Sum-Values @(
            $metricValues["regular_employee_cost"],
            $metricValues["depreciation"],
            $metricValues["social_insurance"],
            $metricValues["plant_welfare"],
            $metricValues["rent"]
        )

        $semiFixed = Sum-Values @(
            $metricValues["repair_consumables"],
            $metricValues["manufacturing_overhead"],
            $metricValues["other_mfg"],
            $metricValues["selling_expense"],
            $metricValues["admin_finance_expense"],
            $metricValues["salary"],
            $metricValues["welfare"],
            $metricValues["office_expense"],
            $metricValues["entertainment_expense"],
            $metricValues["vehicle_expense"],
            $metricValues["bank_interest"],
            $metricValues["other_sga"]
        )

        $fixedCost = Sum-Values @($coreFixed, $semiFixed)
        $otherIncomeAdjustment = $null
        if ($metricValues["other_income"] -ne $null) {
            $otherIncomeAdjustment = -1 * $metricValues["other_income"]
        }
        $discretionaryCost = Sum-Values @(
            $metricValues["other_expense"],
            $otherIncomeAdjustment
        )

        $contributionMargin = $null
        $contributionMarginRatio = $null
        $operatingMargin = $null
        $variableCostRatio = $null
        $fixedCostRatio = $null
        $bepSales = $null
        $safetyMargin = $null

        if ($sales -ne $null -and $sales -ne 0) {
            if ($variableCost -ne $null) {
                $contributionMargin = $sales - $variableCost
                $variableCostRatio = $variableCost / $sales
                $contributionMarginRatio = $contributionMargin / $sales
            }

            if ($operatingProfit -ne $null) {
                $operatingMargin = $operatingProfit / $sales
            }

            if ($fixedCost -ne $null) {
                $fixedCostRatio = $fixedCost / $sales
            }

            if ($fixedCost -ne $null -and $contributionMarginRatio -ne $null -and $contributionMarginRatio -gt 0) {
                $bepSales = $fixedCost / $contributionMarginRatio
                $safetyMargin = ($sales - $bepSales) / $sales
            }
        }

        $isAvailable = $sales -ne $null -and $sales -gt 0
        $candidateFact = [ordered]@{
            monthKey = $monthKey
            entityCode = "TOTAL"
            sourceSheet = "primary_monthly_sheet"
            salesTotal = $sales
            grossProfit = $grossProfit
            variableCost = $variableCost
            fixedCost = $fixedCost
            semiFixedCost = $semiFixed
            discretionaryCost = $discretionaryCost
            contributionMargin = $contributionMargin
            contributionMarginRatio = $contributionMarginRatio
            operatingProfit = $operatingProfit
            operatingMargin = $operatingMargin
            variableCostRatio = $variableCostRatio
            fixedCostRatio = $fixedCostRatio
            bepSales = $bepSales
            safetyMargin = $safetyMargin
            isAvailable = $isAvailable
            rawMetrics = $rawMetrics
        }

        if (-not $factByMonth.ContainsKey($monthKey)) {
            $factByMonth[$monthKey] = $candidateFact
            continue
        }

        $existingFact = $factByMonth[$monthKey]
        if ((Get-FactScore -Fact $candidateFact) -gt (Get-FactScore -Fact $existingFact)) {
            $factByMonth[$monthKey] = $candidateFact
        }
    }

    $facts = @()
    $validation = @()

    foreach ($entry in ($factByMonth.GetEnumerator() | Sort-Object Name)) {
        $fact = $entry.Value

        if ($fact.isAvailable) {
            $facts += $fact
            continue
        }

        $validation += [ordered]@{
            severity = "info"
            ruleCode = "month_unavailable"
            message = "Sales are empty or zero, so the month is hidden from the calendar."
            monthKey = $fact.monthKey
            entityCode = "TOTAL"
        }
    }

    return @{
        Facts = $facts
        Validation = $validation
    }
}

$snapshot = Resolve-SnapshotParts -FileName ([System.IO.Path]::GetFileName($WorkbookPath))
$zip = [System.IO.Compression.ZipFile]::OpenRead($WorkbookPath)

try {
    $sharedStrings = Get-SharedStrings -Zip $zip
    $workbookXml = Load-XmlEntry -Zip $zip -EntryName "xl/workbook.xml"
    $relsXml = Load-XmlEntry -Zip $zip -EntryName "xl/_rels/workbook.xml.rels"

    $wbNs = [System.Xml.XmlNamespaceManager]::new($workbookXml.NameTable)
    $wbNs.AddNamespace("d", $mainNs)
    $wbNs.AddNamespace("r", $relNs)

    $relNsManager = [System.Xml.XmlNamespaceManager]::new($relsXml.NameTable)
    $relNsManager.AddNamespace("p", $pkgNs)

    $firstSheet = $workbookXml.SelectSingleNode("//d:sheets/d:sheet[1]", $wbNs)
    if (-not $firstSheet) {
        throw "No worksheet found in workbook."
    }

    $relMap = @{}
    foreach ($rel in $relsXml.SelectNodes("//p:Relationship", $relNsManager)) {
        $relMap[$rel.Id] = $rel.Target
    }

    $sheetRid = $firstSheet.GetAttribute("id", $relNs)
    $sheetTarget = $relMap[$sheetRid]
    if (-not $sheetTarget) {
        throw "Could not resolve the worksheet relationship."
    }

    $sheetXml = Load-XmlEntry -Zip $zip -EntryName ("xl/" + $sheetTarget)
    $rowMap = Convert-CellMap -SheetXml $sheetXml -SharedStrings $sharedStrings
    $result = Build-MonthFacts -RowMap $rowMap -SnapshotYear $snapshot.Year -SnapshotMonth $snapshot.Month

    $status = "ready"
    if (@($result.Validation | Where-Object { $_.severity -eq "error" }).Count -gt 0) {
        $status = "error"
    } elseif (@($result.Validation | Where-Object { $_.severity -eq "warning" }).Count -gt 0) {
        $status = "warning"
    }

    $output = [ordered]@{
        workbook = [ordered]@{
            sourceFileName = [System.IO.Path]::GetFileName($WorkbookPath)
            snapshotYear = $snapshot.Year
            snapshotMonth = $snapshot.Month
            parserVersion = "powershell-v0.3"
            status = $status
        }
        monthFacts = $result.Facts
        validation = $result.Validation
    }

    $output | ConvertTo-Json -Depth 8 -Compress
} finally {
    $zip.Dispose()
}
