import { WORLD2 } from '../../data/levels/world2';
import { describeChance } from './chanceSuite';

for (const def of WORLD2.slice(8, 12)) describeChance(def);
