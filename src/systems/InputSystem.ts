import Phaser from 'phaser';

export type GameAction = 'attack' | 'dodge' | 'block' | 'skill' | 'interact' | 'potionHealth' | 'potionStamina';

type KeyMap = Record<string, Phaser.Input.Keyboard.Key>;

/** Reads keyboard (PC) and virtual controls (touch overlay) into one input state. */
export class InputSystem {
  private keys: KeyMap = {};
  private virtualHeld = new Set<GameAction>();
  private virtualPressed = new Set<GameAction>();
  private joyX = 0;
  private joyY = 0;
  private joyActive = false;
  private readonly deadzone = 0.22;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.W,
        down: Phaser.Input.Keyboard.KeyCodes.S,
        left: Phaser.Input.Keyboard.KeyCodes.A,
        right: Phaser.Input.Keyboard.KeyCodes.D,
        up2: Phaser.Input.Keyboard.KeyCodes.UP,
        down2: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left2: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right2: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        attack: Phaser.Input.Keyboard.KeyCodes.SPACE,
        attack2: Phaser.Input.Keyboard.KeyCodes.J,
        dodge: Phaser.Input.Keyboard.KeyCodes.SHIFT,
        block: Phaser.Input.Keyboard.KeyCodes.F,
        skill: Phaser.Input.Keyboard.KeyCodes.Q,
        interact: Phaser.Input.Keyboard.KeyCodes.E,
        potionHealth: Phaser.Input.Keyboard.KeyCodes.ONE,
        potionStamina: Phaser.Input.Keyboard.KeyCodes.TWO,
      }) as KeyMap;
    }
  }

  /* ------------------------------------------------------- virtual input */
  setJoystick(x: number, y: number, active: boolean): void {
    this.joyX = active ? x : 0;
    this.joyY = active ? y : 0;
    this.joyActive = active;
  }

  pressVirtual(action: GameAction): void {
    this.virtualHeld.add(action);
    this.virtualPressed.add(action);
  }

  releaseVirtual(action: GameAction): void {
    this.virtualHeld.delete(action);
  }

  releaseAllVirtual(): void {
    this.virtualHeld.clear();
    this.virtualPressed.clear();
    this.joyActive = false;
    this.joyX = 0;
    this.joyY = 0;
  }

  /* ------------------------------------------------------------- queries */
  getMoveVector(): { x: number; y: number } {
    // Touch joystick takes priority when it is actively used.
    if (this.joyActive) {
      const len = Math.hypot(this.joyX, this.joyY);
      if (len > this.deadzone) {
        // remap [deadzone..1] to [0..1], keep 8-way directions precise
        const mag = Math.min(1, (len - this.deadzone) / (1 - this.deadzone));
        return { x: (this.joyX / len) * mag, y: (this.joyY / len) * mag };
      }
      // finger resting inside the deadzone should not fall through to stale input
      return { x: 0, y: 0 };
    }
    let x = 0;
    let y = 0;
    const k = this.keys;
    if (k.left?.isDown || k.left2?.isDown) x -= 1;
    if (k.right?.isDown || k.right2?.isDown) x += 1;
    if (k.up?.isDown || k.up2?.isDown) y -= 1;
    if (k.down?.isDown || k.down2?.isDown) y += 1;
    if (x !== 0 && y !== 0) {
      // normalise diagonals so diagonal movement is never faster
      const inv = Math.SQRT1_2;
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  isDown(action: GameAction): boolean {
    if (this.virtualHeld.has(action)) return true;
    const key = this.keys[action];
    return !!key?.isDown;
  }

  /** Edge-triggered read. Each press is consumed exactly once. */
  wasPressed(action: GameAction): boolean {
    if (this.virtualPressed.has(action)) {
      this.virtualPressed.delete(action);
      return true;
    }
    const key = this.keys[action];
    if (key && Phaser.Input.Keyboard.JustDown(key)) return true;
    return false;
  }

  /** Drops queued edge events (used when a UI panel opens). */
  clearPressed(): void {
    this.virtualPressed.clear();
    for (const key of Object.values(this.keys)) key.reset();
  }

  destroy(): void {
    this.releaseAllVirtual();
    this.keys = {};
  }
}
