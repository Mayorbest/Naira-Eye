// Prints the recording list for voice actors: npm run -s voice-script > VOICE_SCRIPT.md
const nums = ['zero','1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','30','40','50','60','70','80','90','hundred','thousand','million','and'];
const phrases = {
  naira: 'naira', total: 'Total / Everything don reach', added: 'Added', tap_to_add: 'Tap to add',
  cleared: 'Total cleared', shake_again: 'Shake again to clear the total',
  ready: 'Ready. Hold a note in front of the camera', unsure: 'Not sure. Move the note slowly or find more light',
  lang_name: 'Name of this language, in this language',
};
const amounts = [5,10,20,50,100,200,500,1000,1500,2000,2500,3000,3500,4000,4500,5000,10000,20000,50000];
let o = '# Voice recording script\n\nSave each clip as `app/assets/voice/<lang>/<id>.m4a` (lang: en, pcm, yo, ha, ig), then run `npm run gen-clips`.\n';
o += 'Record in a quiet room, phone 20 cm from the mouth, 0.2 s of silence trimmed from each end, same speaker for a whole language.\n\n';
o += '## English & Pidgin: numbers (joined automatically for any total)\n\n| id | say |\n|---|---|\n';
for (const n of nums) o += `| ${n} | ${n} |\n`;
o += '\n## All languages: phrases\n\n| id | meaning |\n|---|---|\n';
for (const [k, v] of Object.entries(phrases)) o += `| ${k} | ${v} |\n`;
o += '\n## Yoruba, Hausa, Igbo: whole amounts (until a native-speaker number composer exists)\n\n| id | meaning |\n|---|---|\n';
for (const a of amounts) o += `| amt_${a} | ${a.toLocaleString('en-NG')} naira |\n`;
console.log(o);
