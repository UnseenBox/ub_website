import { WORLD4 } from '../../data/levels/world4';
import { describeChance } from './chanceSuite';

for (const def of WORLD4) describeChance(def);
