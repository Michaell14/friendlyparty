/** The remote: what a player holds. The laptop frame reuses everything below <Remote/>. */
import './remote.css';
import './screens.css';
import { useDevice } from './device';
import { Remote } from './Remote';

export default function PhoneApp() {
  const ref = useDevice();
  return <div class="ph" ref={ref}><Remote /></div>;
}
