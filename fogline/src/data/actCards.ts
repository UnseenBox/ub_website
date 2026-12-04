// Each act's map: its title and the card shown the first time it opens.

export interface ActCard {
  title: string;
  headline: string;
  card: string[];
}

export const ACT_MAPS: Record<number, ActCard> = {
  1: {
    title: 'HARLOW VALLEY',
    headline: 'The fog took Juniper. Take the cats back.',
    card: [
      'Old valley songs say cats see what people cannot. It is true: they are the only ones who see the fog coming.',
      'So the fog does not kill them. It cages them and drags them to Meridian Station, at the head of the valley.',
      '',
      'Last night it took Juniper, your cat, off the sandbags. Every cat you free pushes the fog back.',
      'You are Warden, the last gunner on the Fogline. Hold the farm. Open the cages.',
    ],
  },
  2: {
    title: 'MILLBROOK',
    headline: 'The town cats are moving north. Stop the convoys.',
    card: [
      'You heard her bell in the fog, going north. Juniper is alive.',
      'In Millbrook the fog is moving the town cats north in caged convoys.',
      '',
      'Cats you free from gold cages join the line. Post them at the windows and train them in the Barracks.',
      'New dead walk here: spitters, screamers and worse. Something is singing on the river.',
    ],
  },
  3: {
    title: 'MERIDIAN',
    headline: 'The cage hall is at Meridian. Break it open.',
    card: [
      'Juniper\'s collar was hooked on a cage on the bridge. The convoys all go one way: to Meridian.',
      'The old rail and mine station is a cage hall now, and under it beats the Heart that keeps it locked.',
      '',
      'Kestrel flies for you. Patches is building attachments for your guns.',
      'Push through the quarry and the rail yard to the gate.',
    ],
  },
  4: {
    title: 'THE NORTH COAST',
    headline: 'The seer cats are on a ghost ship. Get them back.',
    card: [
      'Meridian is open and its cats are free. But Juniper\'s cage stood empty.',
      'The fog kept apart the cats who see it best, its seers, and carried them to the coast.',
      '',
      'Lurkers wait in the mud. Wraiths come in on the spray. A ship with no lights is loading cages.',
      'The Fogline moves north. Listen to the radio, Warden.',
    ],
  },
  5: {
    title: 'THE HIGH PASS',
    headline: 'The last cages are on the summit. So is Juniper.',
    card: [
      'The seers are free, and every one of them stares up at the summit.',
      'What is left of the fog climbed the pass with the last cages, and everything that walks in it is climbing too.',
      '',
      'Her bell rang on the lighthouse radio. She is up there. Bring her home.',
    ],
  },
};
