// Google Apps Script สำหรับ index.html และ watch.html (API.main)
// วางใน Apps Script ที่เปิดจาก Google Sheets แล้วรัน setupScoreboard หนึ่งครั้ง
// เผยแพร่เฉพาะข้อมูลสาธารณะในช่วงที่กำหนดด้านล่าง รวมถึงแถวที่ซ่อนอยู่
const SCORE = {
  standings: {name: 'Standings', range: 'A1:F28'},
  matches: {name: 'Matches', range: 'A1:E48'},
  tournament: {name: 'Tournament', range: 'A1:B20'},
  playoff: {name: 'Playoff', range: 'A1:B13'},
  title: 'PLAY-OFF',
  subtitle: 'GO ROBOT CHALLENGE 2026'
};

const BRACKET_KEYS = [
  'qf1','qf2','qf3','qf4','qf5','qf6','qf7','qf8',
  'sf1','sf2','sf3','sf4','final1','final2','third1','third2',
  'winner','runner1','runner2'
];
const PLAYOFF_KEYS = ['l1','l2','r1','r2'].reduce((keys, side) =>
  keys.concat([side+'_team1', side+'_team2', side+'_winner']), []);

// สร้างเฉพาะแท็บที่ยังไม่มี ไม่แก้ข้อมูลเดิม
// หากใช้ชีตเดิม ให้ปรับ SCORE ให้ตรงกับข้อมูลก่อน Deploy
function setupScoreboard() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('เปิด Apps Script จาก Google Sheets ก่อน');
  const standings = [], matches = [];
  for (const group of ['A','B','C','D']) {
    standings.push(['Group '+group,'','','','',''],
      ['ทีม','ชนะ','เสมอ','แพ้','น้ำหนัก','คะแนน']);
    for (let i=1; i<=4; i++) {
      standings.push([group+i,0,0,0,'',0]);
      for (let j=i+1; j<=4; j++) {
        matches.push(['Match '+(matches.length/2+1),group+i,'VS','',group+j],
          ['','','','','']);
      }
    }
    standings.push(['','','','','','']);
  }
  // Matches ใช้สองแถวต่อคู่ ตัวอย่างแถวผล B2:E2 คือ WIN | 2 | 0 | LOSE
  // เสมอให้ใส่ DRAW ทั้งสองฝั่ง กรอกคะแนนกลุ่มแยกใน Standings
  const fields = keys => [['ช่อง','ชื่อทีม']].concat(keys.map(k => [k,'']));
  function create(config, rows) {
    if (ss.getSheetByName(config.name)) return;
    const tab = ss.insertSheet(config.name);
    tab.getRange(1,1,rows.length,rows[0].length).setValues(rows);
    tab.setColumnWidth(1,160);
    tab.setColumnWidth(2,180);
  }
  create(SCORE.standings, standings);
  create(SCORE.matches, matches);
  create(SCORE.tournament, fields(BRACKET_KEYS));
  create(SCORE.playoff, fields(PLAYOFF_KEYS));
  create({name:'Live'}, [['ช่อง','ลิงก์ถ่ายทอดสด'],['YouTube Live','']]);
  PropertiesService.getScriptProperties().setProperty('SCOREBOARD_ID', ss.getId());
}

function doGet() {
  try {
    const id = PropertiesService.getScriptProperties().getProperty('SCOREBOARD_ID');
    if (!id) throw new Error('กรุณารัน setupScoreboard ก่อน');
    const ss = SpreadsheetApp.openById(id);
    const sourceErrors = [];
    function read(config) {
      const tab = ss.getSheetByName(config.name);
      if (!tab) throw new Error('ไม่พบแท็บ '+config.name);
      const range = tab.getRange(config.range);
      return range.getDisplayValues().map((row,r) => row.map((value,c) => {
        if (/^#(REF!|VALUE!|N\/A|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!)$/.test(value)) {
          sourceErrors.push({sheet:config.name,cell:range.getCell(r+1,c+1).getA1Notation(),error:value});
          return '';
        }
        return value;
      }));
    }
    function bracket(config, keys) {
      const result = {};
      keys.forEach(k => result[k]='');
      for (const [key, team] of read(config)) {
        if (keys.includes(key.trim())) result[key.trim()] = (team || '').trim();
      }
      return result;
    }
    const live = ss.getSheetByName('Live');
    const youtube = live ? live.getRange('B2').getDisplayValue().trim() : '';
    return json_({
      youtube,
      success:true, title:SCORE.title, subtitle:SCORE.subtitle,
      standings:read(SCORE.standings), matches:read(SCORE.matches),
      tournament:bracket(SCORE.tournament, BRACKET_KEYS),
      playoffTournament:bracket(SCORE.playoff, PLAYOFF_KEYS), sourceErrors
    });
  } catch (err) {
    console.error(err);
    const message = /^(กรุณารัน|ไม่พบแท็บ)/.test(err.message) ? err.message :
      'อ่านข้อมูลไม่ได้ โปรดตรวจสิทธิ์และช่วงเซลล์ใน SCORE';
    return json_({success:false,error:message});
  }
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
