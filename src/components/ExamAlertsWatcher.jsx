import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { apiService } from '../services/apiService';

const POLL_MS = 30000;

const REASONS = {
    outside_lab: 'desde fuera del laboratorio',
    other_session: 'desde otro dispositivo',
};

// A student allowed to change computers: releasing unties them from the old one, so the next browser takes over.
function ReleaseButton({ contestId, userId }) {
    const [state, setState] = useState('idle');
    const release = () => {
        setState('busy');
        apiService.delete(`contests/${contestId}/exam-sessions/${encodeURIComponent(userId)}`)
            .then(() => setState('done'))
            .catch(() => setState('error'));
    };
    if (state === 'done') {
        return <span className="text-xs">Listo: ya puede seguir el examen en la nueva computadora.</span>;
    }
    return (
        <button type="button" disabled={state === 'busy'} onClick={release}
            className="rounded border border-white/70 px-2 py-0.5 text-xs font-medium hover:bg-white/10 disabled:opacity-50">
            {state === 'error' ? 'No se pudo, reintentar' : 'Permitir otra computadora'}
        </button>
    );
}

// While staff are in the admin, pops up the attempts the PHP client refused in running exams
// (the contest owner, assistants and administrators; see GET contests/exam-alerts).
export default function ExamAlertsWatcher() {
    const { toast } = useToast();
    const since = useRef(null);

    useEffect(() => {
        let stopped = false;
        const poll = () => {
            const query = since.current ? `?since=${encodeURIComponent(since.current)}` : '';
            apiService.get(`contests/exam-alerts${query}`)
                .then(({ now, items }) => {
                    if (stopped) return;
                    since.current = now;
                    if (!items?.length) return;
                    const first = items[0];
                    toast({
                        variant: 'destructive',
                        duration: 60000,
                        title: items.length === 1 ? 'Intento bloqueado en un examen' : `${items.length} intentos bloqueados en exámenes`,
                        description: (
                            <div className="space-y-1">
                                {items.slice(0, 5).map(item => (
                                    <div key={`${item.contestId}-${item.userId}-${item.ip}-${item.reason}`} className="space-y-1">
                                        <p>{item.userId || 'Alguien sin sesión'} intentó entrar {REASONS[item.reason] ?? ''} en {item.title} (IP {item.ip}).</p>
                                        {item.reason === 'other_session' && item.userId && (
                                            <>
                                                <p className="text-xs">Si el estudiante pidió cambiar de computadora, permítelo. Si no, puede ser otra persona usando su cuenta.</p>
                                                <ReleaseButton contestId={item.contestId} userId={item.userId} />
                                            </>
                                        )}
                                    </div>
                                ))}
                                <a className="underline" href={`/admin/contests/${first.contestId}/monitor`}>Abrir el monitor</a>
                            </div>
                        ),
                    });
                })
                .catch(() => undefined); // the API may not have the endpoint yet; try again on the next poll
        };
        poll();
        const timer = setInterval(poll, POLL_MS);
        return () => { stopped = true; clearInterval(timer); };
    }, [toast]);

    return null;
}
