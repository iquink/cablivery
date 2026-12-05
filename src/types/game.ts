export type StudioMode = 'EDIT' | 'PLAY';

export type GridDirection = 'UP_LEFT' | 'UP_RIGHT' | 'DOWN_RIGHT' | 'DOWN_LEFT';

export interface GridPos {
  readonly x: number;
  readonly y: number;
}

export type EdgeKey = string;

export type SignalChannel = 'A' | 'B' | 'C';

export type EdgeKind = 'NONE' | 'BRIDGE' | 'BARRIER';

export type EdgeState =
  | { readonly kind: 'NONE' }
  | { readonly kind: 'BRIDGE' }
  | { readonly kind: 'BARRIER'; readonly channel: SignalChannel };

export interface BarrierEdge {
  readonly key: EdgeKey;
  readonly channel: SignalChannel;
}

export interface PressurePlate {
  readonly pos: GridPos;
  readonly channel: SignalChannel;
}

export type BoxKind = 'GREEN' | 'RED';

export interface BoxEntity {
  readonly id: string;
  readonly pos: GridPos;
  readonly kind: BoxKind;
}

export interface MonsterEntity {
  readonly id: string;
  readonly pos: GridPos;
  readonly dir: GridDirection;
}

export interface RepeaterNode {
  readonly id: string;
  readonly pos: GridPos;
  readonly isConnected: boolean;
}

export type PortalColor = 'ORANGE' | 'BLUE';

export interface PortalPair {
  readonly orange: GridPos | null;
  readonly blue: GridPos | null;
}

export interface CableSegment {
  readonly from: GridPos;
  readonly to: GridPos;
}

export interface LevelData {
  readonly width: number;
  readonly height: number;
  readonly tiles: GridPos[];
  readonly edges: EdgeKey[];
  readonly barriers?: BarrierEdge[];
  readonly playerStart: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly exitChannel?: SignalChannel | null;
  readonly portalGunPos?: GridPos | null;
  readonly boxes: BoxEntity[];
  readonly monsters: MonsterEntity[];
  readonly repeaters?: GridPos[];
  readonly spoolStands?: GridPos[];
  readonly pressurePlates?: PressurePlate[];
  readonly maxCableLength?: number;
  readonly hardcoreMode?: boolean;
}

export type GameStatus = 'PLAYING' | 'VICTORY' | 'DEFEAT';

export type DefeatReason = 'MONSTER_CAUGHT' | 'CABLE_CUT';

export type GameStepEvent =
  | 'INIT'
  | 'MOVED'
  | 'PUSHED_BOX'
  | 'TELEPORTED_PLAYER'
  | 'TELEPORTED_BOX'
  | 'PORTAL_PLACED'
  | 'PORTAL_GUN_PICKED'
  | 'SPOOL_DROPPED'
  | 'SPOOL_PICKED'
  | 'CABLE_LIMIT_REACHED'
  | 'EXIT_LOCKED_REPEATERS'
  | 'EXIT_LOCKED_CHANNEL'
  | 'EXIT_WITHOUT_SPOOL'
  | 'UNDO';

export interface GameSnapshot {
  readonly playerPos: GridPos;
  readonly boxes: BoxEntity[];
  readonly monsters: MonsterEntity[];
  readonly repeaters: RepeaterNode[];
  readonly portals: PortalPair;
  readonly hasPortalGun: boolean;
  readonly portalGunPos: GridPos | null;
  readonly hasSpool: boolean;
  readonly spoolPos: GridPos | null;
  readonly cablePath: CableSegment[];
  readonly cableJacks: GridPos[];
  readonly cableLength: number;
  readonly status: GameStatus;
  readonly defeatReason: DefeatReason | null;
  readonly turnCount: number;
  readonly lastEvent: GameStepEvent;
}

export interface GameState extends GameSnapshot {
  readonly width: number;
  readonly height: number;
  readonly tiles: GridPos[];
  readonly edges: EdgeKey[];
  readonly barriers: BarrierEdge[];
  readonly spoolStands: GridPos[];
  readonly pressurePlates: PressurePlate[];
  readonly playerStart: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly exitChannel: SignalChannel | null;
  readonly maxCableLength?: number;
  readonly hardcoreMode: boolean;
  readonly history: GameSnapshot[];
}

export type GameAction =
  | { readonly type: 'MOVE'; readonly direction: GridDirection }
  | { readonly type: 'PLACE_PORTAL'; readonly color: PortalColor; readonly target: GridPos }
  | { readonly type: 'TOGGLE_SPOOL' }
  | { readonly type: 'UNDO' }
  | { readonly type: 'RESTART'; readonly level: LevelData };

export type EditorTool =
  | 'TILE'
  | 'EDGE'
  | 'PLAYER'
  | 'EXIT'
  | 'REPEATER'
  | 'SPOOL_STAND'
  | 'BUTTON'
  | 'PORTAL_GUN'
  | 'GREEN_BOX'
  | 'RED_BOX'
  | 'MONSTER';

export interface StoredLevel {
  readonly id: string;
  readonly title: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly data: LevelData;
}

export interface LevelValidationResult {
  readonly valid: boolean;
  readonly reason?: string;
}
