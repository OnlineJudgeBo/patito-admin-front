import { useEffect, useRef } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { apiService } from '../services/apiService';

const POLL_MS = 30000;

const REASONS = {
    outside_lab: 'desde fuera del laboratorio',
    other_session: 'desde otro dispositivo',
};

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
                                    <p key={`${item.contestId}-${item.userId}-${item.ip}-${item.reason}`}>
                                        {item.userId || 'Alguien sin sesión'} intentó entrar {REASONS[item.reason] ?? ''} en {item.title} (IP {item.ip}).
                                    </p>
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
