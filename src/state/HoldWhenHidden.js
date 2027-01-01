import React, { useState } from 'react';
import { useIsFocused } from 'expo-router';
import { StoreContext } from './store';
import { StepsContext } from '../services/steps';

/**
 * A tab that is not on screen keeps the data it last showed, so a tap on one tab does not redraw all the others behind it.
 * The moment it is opened it gets the newest data. (Changes made from a hidden tab still go to the real data: `update` works on the latest.)
 */
export default function HoldWhenHidden({ children }) {
  const focused = useIsFocused();
  const store = React.useContext(StoreContext);
  const steps = React.useContext(StepsContext);
  const [held, setHeld] = useState({ store, steps });
  if (focused && (held.store !== store || held.steps !== steps)) setHeld({ store, steps });
  return (
    <StoreContext.Provider value={focused ? store : held.store}>
      <StepsContext.Provider value={focused ? steps : held.steps}>{children}</StepsContext.Provider>
    </StoreContext.Provider>
  );
}
