import { useCallback, useState } from 'react';
import Onboarding from './screens/Onboarding';
import Conditions from './screens/Conditions';
import Consult from './screens/Consult';
import Plan from './screens/Plan';
import Dashboard from './screens/Dashboard';
import { loadLastReport, loadProfile, saveLastReport, saveProfile } from './lib/storage';
import type { Profile } from '../shared/types';

type Screen = 'onboarding' | 'conditions' | 'consult' | 'plan' | 'routine';

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(loadProfile);
  const [reportId, setReportId] = useState<string | null>(loadLastReport);
  const [condition, setCondition] = useState('');
  const [screen, setScreen] = useState<Screen>(profile ? (reportId ? 'plan' : 'conditions') : 'onboarding');

  const finished = useCallback((id: string) => {
    saveLastReport(id);
    setReportId(id);
    setScreen('plan');
  }, []);

  return (
    <div className="mx-auto min-h-screen max-w-3xl px-5 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-3 py-6">
        <p className="text-2xl font-bold text-leaf-deep">Medha</p>
        {profile && (
          <nav className="flex flex-wrap gap-2" aria-label="Main">
            {reportId && <button className="btn btn-quiet" onClick={() => setScreen('plan')}>My plan</button>}
            <button className="btn btn-quiet" onClick={() => setScreen('routine')}>Today</button>
            <button className="btn btn-quiet" onClick={() => setScreen('conditions')}>New consultation</button>
          </nav>
        )}
      </header>

      <main>
        {screen === 'onboarding' && <Onboarding onDone={(p) => { saveProfile(p); setProfile(p); setScreen('conditions'); }} />}
        {screen === 'conditions' && profile && <Conditions profile={profile} onPick={(c) => { setCondition(c); setScreen('consult'); }} />}
        {screen === 'consult' && profile && <Consult key={condition} profile={profile} condition={condition} onDone={finished} />}
        {screen === 'plan' && reportId && <Plan key={reportId} reportId={reportId} onRoutine={() => setScreen('routine')} />}
        {screen === 'routine' && <Dashboard />}
      </main>
    </div>
  );
}
