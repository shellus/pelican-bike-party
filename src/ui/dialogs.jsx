import { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, CircleHelp, Compass, Feather, Flag, Moon, Palette, Sun, Volume2, VolumeX, Waves, Zap } from 'lucide-react';
import { Avatar, Key, PanelDialog } from './primitives.jsx';
import { SPECIES, COLORS } from '../../shared/world.js';

const COLOR_NAMES = ['珊瑚橙', '阳光黄', '薄荷绿', '海水蓝', '丁香紫', '落日粉'];

export function ProfileDialog({ open, onOpenChange, profile, onSave }) {
  const [draft, setDraft] = useState(profile);
  useEffect(() => { if (open) setDraft(profile); }, [open, profile]);
  function submit(event) {
    event.preventDefault();
    onSave({ ...draft, name: draft.name.trim().slice(0, 12) });
    onOpenChange(false);
  }
  return <PanelDialog open={open} onOpenChange={onOpenChange} title="今天，谁来兜风？" description="八位骑手，随时换一个好心情。">
    <form onSubmit={submit}>
      <label className="field-label" htmlFor="rider-name">你的名字 <span>最多 12 个字</span></label>
      <input id="rider-name" className="text-input" value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} maxLength={12} placeholder="留空，保留现在的名字" autoComplete="nickname" />
      <fieldset className="rider-fieldset"><legend>选位骑手</legend><div className="rider-grid">
        {SPECIES.map(rider => <button type="button" key={rider.id} className={`rider-choice ${draft.species === rider.id ? 'is-selected' : ''}`} aria-pressed={draft.species === rider.id} onClick={() => setDraft({ ...draft, species: rider.id })}>
          <Avatar rider={rider.id} /><span>{rider.name}</span>{draft.species === rider.id && <Check size={15} className="choice-check" aria-hidden="true" />}
        </button>)}
      </div></fieldset>
      <fieldset className="rider-fieldset"><legend><Palette size={16} aria-hidden="true" /> 自行车颜色</legend><div className="color-choices">
        {COLORS.map((color, index) => <button type="button" key={color} title={COLOR_NAMES[index]} aria-label={COLOR_NAMES[index]} aria-pressed={draft.color === color} className={`color-choice ${draft.color === color ? 'is-selected' : ''}`} style={{ '--swatch': color }} onClick={() => setDraft({ ...draft, color })}>{draft.color === color && <Check size={19} aria-hidden="true" />}</button>)}
      </div></fieldset>
      <button className="primary-button dialog-submit" type="submit">就选这个 <Check size={18} aria-hidden="true" /></button>
    </form>
  </PanelDialog>;
}

export function SettingsDialog({ open, onOpenChange, settings, onChange, onHelp }) {
  const change = (key, value) => onChange({ ...settings, [key]: value });
  return <PanelDialog open={open} onOpenChange={onOpenChange} title="调成舒服的样子" description="设置会保存在这台设备上。">
    <div className="settings-row"><div className="setting-copy">{settings.sound ? <Volume2 size={19} /> : <VolumeX size={19} />}<div><strong>小岛声音</strong><span>车铃、收集与互动音效</span></div></div><button type="button" className="toggle" role="switch" aria-label="小岛声音" aria-checked={settings.sound} onClick={() => change('sound', !settings.sound)}><span /></button></div>
    <div className="settings-row"><div className="setting-copy"><Sun size={19} /><div><strong>界面明暗</strong><span>找一个看着舒服的颜色</span></div></div><div className="segmented" aria-label="界面明暗">{[{ id: 'light', name: '晴日', icon: Sun }, { id: 'dark', name: '夜色', icon: Moon }].map(({ id, name, icon: Icon }) => <button type="button" key={id} aria-pressed={settings.theme === id} onClick={() => change('theme', id)}><Icon size={15} />{name}</button>)}</div></div>
    <div className="settings-row"><div className="setting-copy"><Waves size={19} /><div><strong>画面细节</strong><span>卡顿时可切换到流畅</span></div></div><div className="segmented" aria-label="画面细节"><button type="button" aria-pressed={settings.quality === 'low'} onClick={() => change('quality', 'low')}>流畅</button><button type="button" aria-pressed={settings.quality === 'high'} onClick={() => change('quality', 'high')}>精致</button></div></div>
    <div className="settings-row"><div className="setting-copy"><Zap size={19} /><div><strong>减弱动态效果</strong><span>减少镜头与界面动画</span></div></div><button type="button" className="toggle" role="switch" aria-label="减弱动态效果" aria-checked={settings.reducedMotion} onClick={() => change('reducedMotion', !settings.reducedMotion)}><span /></button></div>
    <button type="button" className="text-button help-link" onClick={onHelp}><CircleHelp size={18} />看看怎么玩</button>
  </PanelDialog>;
}

export function HelpDialog({ open, onOpenChange }) {
  return <PanelDialog open={open} onOpenChange={onOpenChange} title="随便骑，都有意思" description="这座小岛没有任务清单，也不用追赶任何人。" className="help-dialog">
    <div className="help-intro"><Compass size={29} /><p>见到朋友，按一下车铃。沿路捡羽毛、一起撞撞球，或者拐上坡道飞一小段。</p></div>
    <div className="controls-list">
      <div><span>骑行 / 转向</span><span><Key>W A S D</Key><small>或</small><Key><ArrowUp size={12} /><ArrowLeft size={12} /><ArrowDown size={12} /><ArrowRight size={12} /></Key></span></div>
      <div><span>跳一下</span><Key>Space</Key></div>
      <div><span>冲刺</span><Key>Shift</Key></div>
      <div><span>打招呼 / 车铃</span><Key>E</Key></div>
      <div><span>俯瞰小岛</span><Key>M</Key></div>
      <div><span>回到广场</span><Key>R</Key></div>
      <div><span>打开聊天</span><Key>Enter</Key></div>
    </div>
    <p className="touch-help">触屏游玩时，用左下摇杆掌握方向，右下按钮跳跃、冲刺和按铃。</p>
    <div className="help-note"><Flag size={20} /><div><strong>想比一圈？随时出发。</strong><p>加入单圈挑战，依次穿过路上的检查点。也可以随时退出，继续兜风。</p></div></div>
    <div className="help-note"><Feather size={20} /><div><strong>只收集此刻的快乐。</strong><p>羽毛只记录本次游玩，没有升级、解锁或赛季。</p></div></div>
  </PanelDialog>;
}
