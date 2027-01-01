/** Templates for data / media blocks. Kept dependency-free so both the
 * markdown parser and the editor UI can use them. */

export const CHART_LINE_TEMPLATE = `{
  "type": "line",
  "title": "Revenue vs costs",
  "x": ["2021", "2022", "2023", "2024"],
  "series": [
    { "name": "Revenue", "values": [14, 19, 27, 41] },
    { "name": "Costs", "values": [9, 11, 15, 20] }
  ],
  "yFormat": "currency"
}`;

export const CHART_FINANCE_TEMPLATE = `{
  "type": "candlestick",
  "title": "ACME · daily",
  "yFormat": "currency",
  "data": [
    { "date": "Jan 2", "open": 182, "high": 188, "low": 179, "close": 186, "volume": 1240 },
    { "date": "Jan 3", "open": 186, "high": 191, "low": 184, "close": 189, "volume": 1380 },
    { "date": "Jan 6", "open": 189, "high": 190, "low": 181, "close": 183, "volume": 1620 },
    { "date": "Jan 7", "open": 183, "high": 185, "low": 176, "close": 178, "volume": 1900 },
    { "date": "Jan 8", "open": 178, "high": 184, "low": 176, "close": 182, "volume": 1510 },
    { "date": "Jan 9", "open": 182, "high": 189, "low": 181, "close": 187, "volume": 1730 },
    { "date": "Jan 10", "open": 187, "high": 194, "low": 186, "close": 192, "volume": 2040 },
    { "date": "Jan 13", "open": 192, "high": 195, "low": 188, "close": 190, "volume": 1420 }
  ]
}`;

export const CHART_PIE_TEMPLATE = `{
  "type": "pie",
  "title": "Revenue mix",
  "x": ["Cloud", "Ads", "Devices", "Other"],
  "series": [{ "name": "Share", "values": [52, 24, 14, 10] }],
  "yFormat": "percent"
}`;

export const TABLE_TEMPLATE = `| Metric | Q1 | Q2 |
| --- | --- | --- |
| Revenue | 12 | 19 |
| Costs | 8 | 11 |`;

export const CHART_TYPE_LABELS: Record<string, string> = {
  line: 'line',
  area: 'area',
  bar: 'bar',
  candlestick: 'candles',
  pie: 'pie',
};
