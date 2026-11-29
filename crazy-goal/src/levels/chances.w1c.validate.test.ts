import { WORLD1 } from '../../data/levels/world1';
import { describeChance } from './chanceSuite';

for (const def of WORLD1.slice(8, 12)) describeChance(def);
