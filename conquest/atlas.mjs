// Army counter anchors are longitude and latitude, independent of screen size.
// Links include both land borders and strategic crossings over sea or neutral land.
const groups = [
  ['North America', 4, [
    ['CAN','Canada',-107,58], ['USA','United States',-100,39], ['MEX','Mexico',-104,23],
    ['GRL','Greenland',-43,71], ['CUB','Cuba',-79,22], ['PAN','Panama',-82,8]
  ]],
  ['South America', 4, [
    ['COL','Colombia',-74,3], ['VEN','Venezuela',-64,8], ['PER','Peru',-76,-10],
    ['BRA','Brazil',-51,-10], ['BOL','Bolivia',-64,-18], ['CHL','Chile',-72,-33], ['ARG','Argentina',-64,-40]
  ]],
  ['Europe', 6, [
    ['GBR','United Kingdom',-4,56], ['ESP','Spain',-5,39], ['FRA','France',1,46],
    ['DEU','Germany',10,51], ['ITA','Italy',14,41], ['SWE','Sweden',16,63],
    ['POL','Poland',21,52], ['UKR','Ukraine',33,49]
  ]],
  ['Asia', 7, [
    ['TUR','Turkey',35,39], ['RUS','Russia',92,62], ['KAZ','Kazakhstan',66,49],
    ['IRN','Iran',52,32], ['SAU','Saudi Arabia',44,22], ['PAK','Pakistan',68,31],
    ['IND','India',79,21], ['MNG','Mongolia',103,47], ['CHN','China',104,34],
    ['THA','Thailand',101,15], ['KOR','South Korea',128,36], ['JPN','Japan',140,40]
  ]],
  ['Africa', 6, [
    ['MAR','Morocco',-7,30], ['DZA','Algeria',5,28], ['LBY','Libya',17,27],
    ['EGY','Egypt',30,26], ['MLI','Mali',-4,17], ['NGA','Nigeria',8,9],
    ['ETH','Ethiopia',39,9], ['COD','DR Congo',23,-3], ['AGO','Angola',17,-13],
    ['ZAF','South Africa',25,-29], ['MDG','Madagascar',47,-20]
  ]],
  ['Oceania', 3, [
    ['IDN','Indonesia',113,-3], ['PNG','Papua New Guinea',145,-6],
    ['AUS','Australia',134,-25], ['NZL','New Zealand',171,-43]
  ]]
];
export const COUNTRIES=[];
export const REGIONS=groups.map(([name,bonus,rows],region)=>{
  const members=rows.map(([code,label,lon,lat])=>{
    const id=COUNTRIES.length;
    COUNTRIES.push({id,code,name:label,lon,lat,region,neighbors:[]});
    return id;
  });
  return {name,bonus,members};
});
const byCode=new Map(COUNTRIES.map(c=>[c.code,c]));
const links={
  CAN:'USA GRL',USA:'MEX CUB JPN',MEX:'CUB PAN',GRL:'GBR SWE',CUB:'PAN VEN',PAN:'COL',
  COL:'VEN BRA PER',VEN:'BRA',PER:'BRA BOL CHL',BRA:'BOL ARG MLI',BOL:'CHL ARG',CHL:'ARG NZL',ARG:'ZAF',
  GBR:'ESP FRA SWE',ESP:'FRA MAR',FRA:'DEU ITA',DEU:'SWE POL ITA',ITA:'UKR LBY',SWE:'POL RUS',POL:'UKR RUS',UKR:'RUS TUR',
  TUR:'RUS IRN EGY',RUS:'KAZ MNG CHN JPN',KAZ:'IRN PAK CHN MNG',IRN:'SAU PAK',SAU:'EGY ETH IND',
  PAK:'IND CHN',IND:'CHN THA',MNG:'CHN',CHN:'THA KOR',KOR:'JPN',THA:'IDN',JPN:'PNG',
  MAR:'DZA MLI',DZA:'MLI LBY NGA',LBY:'EGY NGA',EGY:'ETH',MLI:'NGA',NGA:'COD AGO ETH',ETH:'COD MDG',
  COD:'AGO ZAF',AGO:'ZAF',ZAF:'MDG',MDG:'AUS',IDN:'AUS PNG',PNG:'AUS NZL',AUS:'NZL'
};
for(const [code,others] of Object.entries(links)){
  const src=byCode.get(code);
  for(const next of others.split(' ')){
    const dest=byCode.get(next);
    src.neighbors.push(dest.id);
    dest.neighbors.push(src.id);
  }
}
