import { Redirect } from 'expo-router';

/** A link or notification that points to a screen that does not exist goes to Home instead of showing the framework's error page. */
export default function NotFound() {
  return <Redirect href="/" />;
}
