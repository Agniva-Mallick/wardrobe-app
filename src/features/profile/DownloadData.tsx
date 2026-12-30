import { Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { localIsoDate } from '@/engine/dates';
import { downloadFile } from '@/lib/download';
import { exportMyData } from './exportData';

type State = { step: 'idle' | 'working' | 'saved' | 'failed' };

/**
 * "Download my data": everything the app stores about you as one JSON file, made on the phone
 * from the same RLS-protected reads the app already does (no server code, nothing new to
 * secure). Pairs with Delete account: take a copy, then delete.
 */
export function DownloadData() {
  const [state, setState] = useState<State>({ step: 'idle' });

  async function run() {
    setState({ step: 'working' });
    try {
      downloadFile(await exportMyData(localIsoDate()));
      setState({ step: 'saved' });
    } catch {
      setState({ step: 'failed' });
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        fullWidth
        className="mt-2"
        loading={state.step === 'working'}
        onClick={() => {
          void run();
        }}
      >
        {state.step === 'working' ? null : <Download aria-hidden className="size-5" />}
        Download my data
      </Button>
      {state.step === 'saved' ? (
        <p role="status" className="px-4 text-center text-sm text-stone-600">
          Saved to your downloads: one JSON file. Photos aren&apos;t in it; they stay in the app.
        </p>
      ) : null}
      {state.step === 'failed' ? (
        <p role="alert" className="px-4 text-center text-sm text-red-700">
          Couldn&apos;t download your data. Check your connection and try again.
        </p>
      ) : null}
    </>
  );
}
