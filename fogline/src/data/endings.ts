// The epilogues after the last battle of Acts 3, 4 and 5: a title and the story, line by line
// (narration has no speaker; radio lines show the speaker's portrait).

export interface EndingLine {
  who?: string;
  text: string;
}

export interface Ending {
  title: string;
  lines: EndingLine[];
}

export const ENDINGS: Record<3 | 4 | 5, Ending> = {
  // After the Heart: Meridian is open, but Juniper's cage is empty.
  3: {
    title: 'MERIDIAN IS OPEN',
    lines: [
      { text: 'The Heart stopped at 04:12. By sunrise the cage hall at Meridian stood open, and the cats came out into the light.' },
      { who: 'HALE', text: 'Every bunker on the Fogline reports clear skies. We held. Then we pushed.' },
      { who: 'VARGA', text: 'I have counted three hundred cats so far. Every one of them pushes the fog back.' },
      { who: 'MEATBALL', text: 'Meatball found the kitchen. Meatball is staying here forever.' },
      { who: 'KESTREL', text: 'First flight in weeks with nothing to shoot at. Boring. I love it.' },
      { text: 'At the end of the hall, one cage with a red tag stood empty. Juniper had been there. She was gone.' },
      { who: 'VARGA', text: 'The fog kept the cats who see it best apart. It has taken them to the coast.' },
    ],
  },
  // After the Bloom: the ghost ship is burning; the seers are free, and one bell is still missing.
  4: {
    title: 'THE SEERS COME HOME',
    lines: [
      { text: 'The Bloom burned for two days in the yard of Fort Ashby. The ghost ship ran aground at Gull Point, and its holds were full of cats.' },
      { who: 'HALE', text: 'The fishing boats are back out. Every cat off that ship is fed and counted.' },
      { who: 'VARGA', text: 'The old songs say the fog is born on the summit. The seers keep staring north.' },
      { who: 'DUCHESS', text: 'I shall miss the mortar. Do not tell anyone I said that.' },
      { who: 'ROOK', text: 'First thing I am doing is sleeping for a week. In a sunbeam.' },
      { text: 'That night the radio at the lighthouse crackled once more. Far off, a bell. A small meow.' },
      { who: 'HALE', text: 'Warden, the summit village has stopped answering. Pack your rifle. Bring her home.' },
    ],
  },
  // After the twin giants: the last cage, and Juniper.
  5: {
    title: 'JUNIPER IS HOME',
    lines: [
      { text: 'It snowed on the pass for three days. When it stopped, there was no fog anywhere between the mountains and the sea.' },
      { text: 'In the last cage on the mountain, a small black-and-white cat looked up and rang her bell.' },
      { who: 'VARGA', text: 'Every cat in the valley is free. Nothing will come out of that fog unseen again.' },
      { who: 'PATCHES', text: 'The farm bunker stays, though. I am keeping it oiled. Just in case.' },
      { who: 'DIESEL', text: 'Truck needs new paint. And a new everything. Worth it.' },
      { who: 'HALE', text: 'Warden: thank you. Every one of those cats got home because you held.' },
      { text: 'Juniper sleeps on the sandbags now, purring, with one eye open on the valley.' },
    ],
  },
};
