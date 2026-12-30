import { useProfile } from '../../context/profile';
import useJourney from '../path/useJourney';
import { REPORT_TYPES } from '../reports/reportTypes';
import { reportGoal, selectedGoal } from './standGoal';

export default function useWeekGoal(week) {
  const { profile, isPremium } = useProfile();
  const { reportGoal: selected } = useJourney();
  const type = selectedGoal(REPORT_TYPES, selected);
  const goal = reportGoal(profile, week, isPremium);
  return { type, goal, isPremium, freeAccess: profile?.free_access };
}
