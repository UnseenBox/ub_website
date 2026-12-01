import { WORLD3 } from '../../data/levels/world3';
import { describeChance } from './chanceSuite';

for (const def of WORLD3) describeChance(def);
