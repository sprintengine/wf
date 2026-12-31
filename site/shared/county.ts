/** The counties of Ireland, all 32, as the riding places name them. */
const IRISH = new Set(
  (
    "Antrim Armagh Carlow Cavan Clare Cork Derry Donegal Down Dublin Fermanagh " +
    "Galway Kerry Kildare Kilkenny Laois Leitrim Limerick Longford Louth Mayo " +
    "Meath Monaghan Offaly Roscommon Sligo Tipperary Tyrone Waterford Westmeath " +
    "Wexford Wicklow"
  ).split(" "),
);

/**
 * A county as it is written after a place: "Co. Dublin" in Ireland, and in
 * Britain, where nobody says it, the name alone: "Cornwall".
 */
export const countyName = (county: string): string =>
  IRISH.has(county) ? `Co. ${county}` : county;
