// Invented players. The faces are synthetic (see tools/build_players.py) and are not modelled on anyone.
const H = { shirt: '#b3162a', trim: '#d8a42c', num: '#fff3da', sleeve: '#9a1022', shorts: '#1a1d26', socks: '#b3162a', crest: 'K' }, W = { shirt: '#eef0f2', trim: '#2456b5', num: '#12306e', sleeve: '#2456b5', shorts: '#2456b5', socks: '#eef0f2', band: true, crest: 'P' };
const gk = (c, d) => ({ shirt: c, trim: c, num: '#ffffff', sleeve: c, shorts: d, socks: c, gk: true, band: true });
export const TEAMS = [{ name: 'Kathmandu', short: 'KTM' }, { name: 'Pokhara', short: 'PKR' }];
export const LOOKS = [ // eight a side: pivot, left ala, right ala, fixo, keeper, then the bench (ala, fixo, pivot)
  { ...H, face: 'h0', name: 'Suman Rai', n: '10', shoe: '#e8e4d8' }, { ...H, face: 'h1', name: 'Bikash Karki', n: '7', shoe: '#2fc6c0' }, { ...H, face: 'h2', name: 'Nima Gurung', n: '11', shoe: '#f0b42a' }, { ...H, face: 'h3', name: 'Rajan Thapa', n: '4', shoe: '#15181d' }, { ...gk('#1e8a5a', '#11432e'), face: 'h4', name: 'Dipesh Shahi', n: '1', shoe: '#15181d' },
  { ...H, face: 'h5', name: 'Anish Tamang', n: '8', shoe: '#e23b4e' }, { ...H, face: 'h6', name: 'Prakash Bhandari', n: '5', shoe: '#15181d' }, { ...H, face: 'h7', name: 'Sagar Limbu', n: '19', shoe: '#e8e4d8' },
  { ...W, face: 'a0', name: 'Aarav Pun', n: '9', shoe: '#ff7a2e' }, { ...W, face: 'a1', name: 'Daniel Okoro', n: '8', shoe: '#f2f2ee' }, { ...W, face: 'a2', name: 'Kiran Magar', n: '17', shoe: '#c22' }, { ...W, face: 'a3', name: 'Prabin Lama', n: '5', shoe: '#1b2a4a' }, { ...gk('#e2a52a', '#1c1a17'), num: '#1c1408', face: 'a4', name: 'Samir Haddad', n: '12', shoe: '#1c1c1c' },
  { ...W, face: 'a5', name: 'Joel Mensah', n: '14', shoe: '#f0b42a' }, { ...W, face: 'a6', name: 'Milan Thakuri', n: '6', shoe: '#e8e4d8' }, { ...W, face: 'a7', name: 'Roshan Ale', n: '20', shoe: '#2fc6c0' },
];
