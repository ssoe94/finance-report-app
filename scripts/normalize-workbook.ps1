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
    if (-not $entry) { return $strings }
    $reader = [System.IO.StreamReader]::new($entry.Open())
    try { $xml = [xml]$reader.ReadToEnd() } finally { $reader.Dispose() }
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
    if (-not $entry) { return $null }
    $reader = [System.IO.StreamReader]::new($entry.Open())
    try { return [xml]$reader.ReadToEnd() } finally { $reader.Dispose() }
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
    $cellType = $Cell.t
    $valueNode = $Cell.SelectSingleNode("./d:v", $NamespaceManager)
    $inlineNode = $Cell.SelectSingleNode(".//d:t", $NamespaceManager)
    if ($cellType -eq "s" -and $valueNode) {
        $index = [int]$valueNode.InnerText
        if ($index -ge 0 -and $index -lt $SharedStrings.Count) { return $SharedStrings[$index] }
    }
    if ($inlineNode) { return $inlineNode.InnerText }
    if ($valueNode) { return $valueNode.InnerText }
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
            $cellMap[(Get-ColumnIndex -CellReference $cell.r)] = Get-CellValue -Cell $cell -SharedStrings $SharedStrings -NamespaceManager $namespaceManager
        }
        $rowMap[$rowNumber] = $cellMap
    }
    return $rowMap
}

function Resolve-SnapshotParts {
    param([string]$FileName)
    if ($FileName -match "(\d{4})(\d{2})") {
        return @{ Year = [int]$matches[1]; Month = [int]$matches[2] }
    }
    return @{ Year = $null; Month = $null }
}

function Resolve-MonthKey {
    param([string]$MonthHeader, [int]$SnapshotYear, [int]$SnapshotMonth)
    if (-not ($MonthHeader -match "(\d{1,2})月")) { return $null }
    $monthNumber = [int]$matches[1]
    $year = $SnapshotYear
    if ($SnapshotMonth -le 3 -and $monthNumber -gt $SnapshotMonth) {
        $year = $SnapshotYear - 1
    }
    return "{0}-{1}" -f $year, $monthNumber.ToString("00")
}

function Normalize-Number {
    param([string]$Value)
    if ([string]::IsNullOrWhiteSpace($Value)) { return $null }
    if ($Value -in @("-", "#DIV/0!")) { return $null }
    $clean = $Value -replace ",", ""
    $number = 0.0
    if ([double]::TryParse($clean, [ref]$number)) { return $number }
    return $null
}

function Get-RowLabel {
    param($RowValues)
    $parts = @()
    foreach ($index in 1..3) {
        if ($RowValues.ContainsKey($index)) {
            $value = [string]$RowValues[$index]
            if (-not [string]::IsNullOrWhiteSpace($value)) { $parts += $value.Trim() }
        }
    }
    return ($parts -join " ").Trim()
}

function Get-CanonicalMapping {
    return [ordered]@{
        "销售总额" = @{ key = "sales_total"; tag = "unknown" }
        "销售毛利" = @{ key = "gross_profit_total"; tag = "unknown" }
        "制造成本" = @{ key = "manufacturing_cost"; tag = "variable" }
        "材料费" = @{ key = "material_cost"; tag = "variable" }
        "原材料费" = @{ key = "raw_material_cost"; tag = "variable" }
        "副材料费" = @{ key = "sub_material_cost"; tag = "variable" }
        "半成品" = @{ key = "semi_finished_goods"; tag = "variable" }
        "人工费" = @{ key = "labor_cost"; tag = "semi_fixed" }
        "正式员工" = @{ key = "regular_employee_cost"; tag = "core_fixed" }
        "小时工" = @{ key = "hourly_labor_cost"; tag = "variable" }
        "制造费用" = @{ key = "manufacturing_overhead"; tag = "semi_fixed" }
        "修理消耗费用" = @{ key = "repair_consumables"; tag = "semi_fixed" }
        "折旧费" = @{ key = "depreciation"; tag = "core_fixed" }
        "外部加工费" = @{ key = "outsourced_processing_fee"; tag = "variable" }
        "电费" = @{ key = "electricity_cost"; tag = "variable" }
        "社会保险费" = @{ key = "social_insurance"; tag = "core_fixed" }
        "租赁费" = @{ key = "rent"; tag = "core_fixed" }
        "销售费用" = @{ key = "selling_expense"; tag = "semi_fixed" }
        "管理，财务费用" = @{ key = "admin_finance_expense"; tag = "semi_fixed" }
        "工资" = @{ key = "salary"; tag = "semi_fixed" }
        "福利费" = @{ key = "welfare"; tag = "semi_fixed" }
        "办公费" = @{ key = "office_expense"; tag = "semi_fixed" }
        "业务招待费" = @{ key = "entertainment_expense"; tag = "semi_fixed" }
        "车费" = @{ key = "vehicle_expense"; tag = "semi_fixed" }
        "银行利息等" = @{ key = "bank_interest"; tag = "semi_fixed" }
        "销售利润" = @{ key = "operating_profit"; tag = "unknown" }
        "其他业务收入/营业外收入" = @{ key = "other_income"; tag = "discretionary" }
        "其他业务支出/营业外支出" = @{ key = "other_expense"; tag = "discretionary" }
        "利润总额" = @{ key = "profit_before_tax"; tag = "unknown" }
    }
}
