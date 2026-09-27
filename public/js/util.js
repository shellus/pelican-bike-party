// 随机中文名 + 浏览器身份存档（pid/token，"密码"用户无感知）
const PRE = ['追风', '闪电', '疾风', '旋风', '雷霆', '狂飙', '飞驰', '逐浪', '踏云', '乘风', '破晓', '星野', '流云', '烈焰', '晨曦', '夜行'];
const SUF = ['鹈鹕', '飞车', '骑士', '车神', '小将', '大侠', '旅人', '先锋', '追风者', '飙车王'];

export function randomName() {
  const p = PRE[Math.floor(Math.random() * PRE.length)];
  const s = SUF[Math.floor(Math.random() * SUF.length)];
  return p + s;
}

const KEY = 'pelican-identity-v1';

export function loadIdentity() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY));
    if (o && typeof o.pid === 'string' && typeof o.token === 'string') return o;
  } catch (e) {}
  return null;
}

export function newIdentity() {
  const r = () => Math.random().toString(36).slice(2, 10);
  return { pid: 'p' + r(), token: r() + r() };
}

export function saveIdentity(id) {
  try { localStorage.setItem(KEY, JSON.stringify({ pid: id.pid, token: id.token })); } catch (e) {}
}

// ---- 完整玩家档案（8 物种，服务端白名单之外的真实身份放这里）----
const PKEY = 'pelican-profile-v2';
export const VALID_SPECIES = ['pelican', 'croc', 'duck', 'frog', 'rabbit', 'cat', 'penguin', 'turtle'];
export const VALID_COLORS = ['#ff6b6b', '#ffa502', '#2ed573', '#1e90ff', '#a55eea', '#ff7f50'];

export function saveProfile(p) {
  try {
    localStorage.setItem(PKEY, JSON.stringify({
      name: String(p.name || '').slice(0, 12),
      species: VALID_SPECIES.includes(p.species) ? p.species : 'pelican',
      color: VALID_COLORS.includes(p.color) ? p.color : VALID_COLORS[0],
    }));
  } catch (e) {}
}

export function loadProfile() {
  try {
    const o = JSON.parse(localStorage.getItem(PKEY));
    if (o && typeof o.name === 'string' && VALID_SPECIES.includes(o.species) && VALID_COLORS.includes(o.color)) return o;
  } catch (e) {}
  return null;
}
