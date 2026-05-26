export interface SideCard {
  name: string;
  quantity: number;
}

export type Matchup = {
  id: string;
  name: string;
  colorIndex: number;
};

export interface SideboardPlan {
  [matchupId: string]: {
    in:  { [cardName: string]: number };
    out: { [cardName: string]: number };
  };
}

export type GameMode = 'play' | 'draw';

export interface Plans {
  play: SideboardPlan;
  draw: SideboardPlan;
}
