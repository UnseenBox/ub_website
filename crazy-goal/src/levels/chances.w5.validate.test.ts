import { WORLD5 } from '../../data/levels/world5';
import { describeChance } from './chanceSuite';

for (const def of WORLD5) describeChance(def);
