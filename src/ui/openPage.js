import { router } from 'expo-router';
import { calm } from '../logic/calmTap';

/** Opens a page. Two quick taps open it once, so one Back is always enough. */
export const openPage = (to) => { if (calm('open-page')) router.push(to); };
