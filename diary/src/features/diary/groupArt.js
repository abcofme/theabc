import remember from '../../assets/pairs/memories.webp';
import plans from '../../assets/reports/memory-calendar.webp';
import leaf from '../../assets/icons/leaf.webp';
import think from '../../assets/icons/brain.webp';
import { dayGroups } from './dayStars';

const icons = { keep:remember, later:plans, release:leaf, think };
export const groupArt = new Map([...dayGroups].map(([key, label]) => [label, icons[key]]));
