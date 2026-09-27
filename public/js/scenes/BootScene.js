// BootScene：预加载共享美术（8 物种墨线骑手），完成后进大厅
export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    // 角色：纸纹杂志风墨线 8 物种（见 art-inbox/vet/riders_vet.py）
    for (const id of ['pelican', 'croc', 'duck', 'frog', 'rabbit', 'cat', 'penguin', 'turtle']) {
      this.load.image(`rider-${id}`, `assets/riders/rider-${id}.png`);
    }
  }

  create() {
    this.scene.start('lobby');
  }
}
