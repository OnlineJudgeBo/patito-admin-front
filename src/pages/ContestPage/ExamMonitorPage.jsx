import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiService } from '../../services/apiService';
import { ACTION_BUTTON } from './adminStyles';

const REFRESH_MS = 30000;

const ALERT_LABELS = {
    OUTSIDE_LAB: 'Fuera del laboratorio',
    CONCURRENT_USE: 'Actividad simultánea probable',
    MULTIPLE_IPS: 'Varias IPs',
    SHARED_IP: 'IP compartida',
    IP_CAPTURE: 'IP del proxy',
    SIMILAR_CODE: 'Código similar',
};

const SEVERITY_STYLES = {
    high: 'border-red-300 bg-red-50 text-red-800',
    medium: 'border-amber-300 bg-amber-50 text-amber-800',
};

const EVENT_REASONS = {
    outside_lab: 'Fuera del laboratorio',
    other_session: 'Otra computadora',
};

const formatDateTime = (value) => new Date(value).toLocaleString('es-BO');

// Excel in Spanish opens ";"-separated files with the BOM as UTF-8.
const downloadCsv = (fileName, rows) => {
    const cell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const text = '\uFEFF' + rows.map(row => row.map(cell).join(';')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(link.href);
};

// What the staff member did, as read in "Atendida por X a las 10:05: ...".
const ACTION_LABELS = {
    release: 'se le permitió seguir el examen en otra computadora',
    logout_all: 'se cerraron todas sus sesiones',
    logout_device: 'se cerró la sesión de la otra computadora',
};

// Alerts a viewer closed, per browser; storage can be missing (private window), so every access is guarded.
const closedKey = (contestId) => `exam-monitor-closed-${contestId}`;
const alertKey = (alert) => `${alert.code}|${alert.userIds.join(',')}|${alert.ips.join(',')}`;
const readClosed = (contestId) => {
    try { return JSON.parse(localStorage.getItem(closedKey(contestId)) || '[]'); } catch { return []; }
};

const toMs = (value) => new Date(String(value).replace(' ', 'T')).getTime();

// Exams can last days: a time that is not from today carries its date, so first and last seen read right.
const formatTime = (value) => {
    const date = new Date(String(value).replace(' ', 'T'));
    const time = date.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return date.toDateString() === new Date().toDateString()
        ? time
        : `${date.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit' })} ${time}`;
};

export default function ExamMonitorPage() {
    const { contestId } = useParams();
    const [monitor, setMonitor] = useState(null);
    const [closed, setClosed] = useState(() => readClosed(contestId));
    const closeAlert = (alert) => {
        const next = [...closed, alertKey(alert)];
        setClosed(next);
        try { localStorage.setItem(closedKey(contestId), JSON.stringify(next)); } catch { /* kept for this visit only */ }
    };
    const [error, setError] = useState(null);
    const [onlyFlagged, setOnlyFlagged] = useState(false);
    const [releasing, setReleasing] = useState(null);
    const [notice, setNotice] = useState(null);

    const load = useCallback(() => {
        apiService.get(`contests/${contestId}/exam-monitor`)
            .then(data => { setMonitor(data); setError(null); })
            .catch(err => setError(err?.response?.data?.message ?? 'No se pudo cargar el monitoreo.'));
    }, [contestId]);

    useEffect(() => {
        load();
        const timer = setInterval(load, REFRESH_MS);
        return () => clearInterval(timer);
    }, [load]);

    // The student's next page, from whatever computer, takes over the exam.
    const release = (userId) => {
        setReleasing(userId);
        apiService.delete(`contests/${contestId}/exam-sessions/${encodeURIComponent(userId)}`)
            .then(load)
            .catch(() => setError('No se pudo permitir el cambio de computadora.'))
            .finally(() => setReleasing(null));
    };

    // Closes the user's PHP sessions on their next page: one browser (device) or all of them.
    const logOut = (userId, device) => {
        const query = device ? `?device=${device}` : '';
        apiService.create(`contests/${contestId}/exam-sessions/${encodeURIComponent(userId)}/logout${query}`, {})
            .then(() => setNotice(device
                ? `Se cerrará la sesión de ${userId} en esa computadora en su próxima página.`
                : `Se cerrarán todas las sesiones de ${userId} en su próxima página.`))
            .catch(() => setError('No se pudo cerrar la sesión.'));
    };

    // Who was refused and who logged in or submitted from outside the lab, for the exam record.
    const downloadReport = () => {
        const rows = [['Tipo', 'Usuario', 'IP', 'Detalle', 'Cantidad', 'Primera vez', 'Última vez', 'Atendido']];
        monitor.events.forEach(event => rows.push([
            'Intento bloqueado', event.userId || 'sin sesión', event.ip, EVENT_REASONS[event.reason] ?? event.reason,
            event.attempts, formatDateTime(event.firstAt), formatDateTime(event.lastAt),
            eventHandledBy(event) ? describe(eventHandledBy(event)) : '',
        ]));
        if (monitor.labIps.length > 0) {
            monitor.participants.forEach(participant => participant.ips
                .filter(usage => !usage.isLab)
                .forEach(usage => rows.push([
                    'Actividad fuera del laboratorio', participant.userId, usage.ip,
                    `${usage.logins} logins, ${usage.submissions} envíos`, usage.logins + usage.submissions,
                    formatDateTime(usage.firstSeen), formatDateTime(usage.lastSeen), '',
                ])));
        }
        monitor.alerts.forEach(alert => rows.push([
            `Alerta: ${ALERT_LABELS[alert.code] ?? alert.code}`, alert.userIds.join(', '), alert.ips.join(', '), alert.message, '', '', '',
            alertHandledBy(alert) ? describe(alertHandledBy(alert)) : '',
        ]));
        actions.forEach(action => rows.push([
            'Acción del docente', action.userId, '', ACTION_LABELS[action.action] ?? action.action, '', '', formatDateTime(action.doneAt), action.doneBy,
        ]));
        downloadCsv(`examen-${contestId}-reporte.csv`, rows);
    };

    if (error && !monitor) {
        return <div className="p-4 text-red-600">{error}</div>;
    }

    if (!monitor) {
        return <div className="p-4 text-center">Cargando...</div>;
    }

    // The last thing staff did about a user (release, log out) at or after `after`, if any.
    const actions = monitor.actions ?? [];
    const handledAfter = (userId, after) => [...actions].reverse()
        .find(action => action.userId.toLowerCase() === userId.toLowerCase() && toMs(action.doneAt) >= after);
    const describe = (action) => `Atendida por ${action.doneBy} a las ${formatTime(action.doneAt)}: ${ACTION_LABELS[action.action] ?? action.action}`;

    // Alerts come from the whole exam history; one is handled when staff acted on every user in it after
    // the last use of the suspicious IP: the newest outside-lab IP, or without lab IPs every IP but the
    // one in use now (the most recent). Similar code is not something a release answers.
    const alertHandledBy = (alert) => {
        if (alert.code === 'SIMILAR_CODE' || alert.userIds.length === 0) return null;
        let last = null;
        for (const userId of alert.userIds) {
            const participant = monitor.participants.find(item => item.userId.toLowerCase() === userId.toLowerCase());
            const usages = (participant?.ips ?? []).filter(usage => alert.ips.length === 0 || alert.ips.includes(usage.ip));
            const outside = usages.filter(usage => !usage.isLab).map(usage => toMs(usage.lastSeen));
            const times = usages.map(usage => toMs(usage.lastSeen)).sort((a, b) => b - a);
            const lastSeen = monitor.labIps.length > 0 && outside.length > 0
                ? Math.max(...outside)
                : (times.length > 1 ? times[1] : times[0] ?? 0);
            const action = handledAfter(userId, lastSeen);
            if (!action) return null;
            last = action;
        }
        return last;
    };
    const eventHandledBy = (event) => (event.reason === 'other_session' && event.userId ? handledAfter(event.userId, toMs(event.lastAt)) : null);
    const lastActionOf = (userId) => handledAfter(userId, 0);
    const isPast = (alert) => Boolean(alertHandledBy(alert)) || closed.includes(alertKey(alert));
    const alerts = monitor.alerts.filter(alert => !isPast(alert));
    const pastAlerts = monitor.alerts.filter(isPast);
    const events = monitor.events.filter(event => !eventHandledBy(event));
    const pastEvents = monitor.events.filter(event => eventHandledBy(event));

    const eventsTable = (list) => (
        <table className="table-auto w-full border-collapse text-sm">
                            <thead className="bg-gray-700 text-white">
                                <tr>
                                    <th className="px-4 py-2 text-left">Usuario</th>
                                    <th className="px-4 py-2 text-left">IP</th>
                                    <th className="px-4 py-2 text-left">Motivo</th>
                                    <th className="px-4 py-2">Intentos</th>
                                    <th className="px-4 py-2">Primera vez</th>
                                    <th className="px-4 py-2">Última vez</th>
                                    <th className="px-4 py-2"></th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {list.map(event => (
                                    <tr key={`${event.userId}-${event.ip}-${event.reason}`}>
                                        <td className="px-4 py-2">{event.userId || <span className="text-gray-500">sin sesión</span>}</td>
                                        <td className="px-4 py-2">{event.ip}</td>
                                        <td className="px-4 py-2">
                                            {EVENT_REASONS[event.reason] ?? event.reason}
                                            {eventHandledBy(event) && <div className="text-xs">{describe(eventHandledBy(event))}</div>}
                                        </td>
                                        <td className="px-4 py-2 text-center font-semibold">{event.attempts}</td>
                                        <td className="px-4 py-2 text-center">{formatTime(event.firstAt)}</td>
                                        <td className="px-4 py-2 text-center">{formatTime(event.lastAt)}</td>
                                        <td className="px-4 py-2 text-right">
                                            {event.userId && event.device && (
                                                <button type="button" onClick={() => logOut(event.userId, event.device)}
                                                    className={ACTION_BUTTON}>
                                                    Cerrar sesión de esa PC
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
    );

    const participants = onlyFlagged
        ? monitor.participants.filter(participant => participant.alertCodes.length > 0)
        : monitor.participants;

    return (
        <div className="container mx-auto p-4 w-full min-w-full">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                    <h1 className="text-2xl font-bold">Monitoreo de examen: {monitor.title}</h1>
                    <p className="text-sm text-gray-500">
                        {monitor.startTime} → {monitor.endTime} · Actualizado {formatTime(monitor.generatedAt)} (cada 30 s)
                        {monitor.labIps.length > 0 && <> · Laboratorio: <span>{monitor.labIps.join(', ')}</span></>}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <a href={`/admin/contests/${contestId}/machines`} className={ACTION_BUTTON}>Máquinas</a>
                    <a href={`/admin/contests/${contestId}/similarity`} className={ACTION_BUTTON}>Similitud</a>
                    <button type="button" onClick={downloadReport} className={ACTION_BUTTON}>Descargar reporte (CSV)</button>
                    <button type="button" onClick={load} className={ACTION_BUTTON}>Actualizar ahora</button>
                </div>
            </div>

            {error && <div className="mb-2 text-sm text-red-600">{error}</div>}
            {notice && <div className="mb-2 text-sm text-green-700">{notice}</div>}

            <p className="mb-3 text-xs text-gray-500">
                La IP es un indicio, no una prueba: se marca actividad desde IP distintas con 5 minutos o menos de diferencia. Los datos móviles cambian de IP y un laboratorio comparte una sola IP pública.
                {' '}El código similar sale de la última corrida del anti-plagio (página Similitud).
            </p>

            <section className="mb-6 space-y-2">
                {alerts.length === 0
                    ? <div className="rounded border border-green-300 bg-green-50 p-3 text-green-800">Sin alertas pendientes.</div>
                    : alerts.map(alert => (
                        <div key={alertKey(alert)} className={`flex items-start gap-2 rounded border p-3 ${SEVERITY_STYLES[alert.severity] ?? SEVERITY_STYLES.medium}`}>
                            <div className="flex-1">
                                <span className="mr-2 font-semibold">{ALERT_LABELS[alert.code] ?? alert.code}</span>
                                {alert.message}
                                {alert.ips.length > 0 && <span className="ml-2 text-xs">[{alert.ips.join(', ')}]</span>}
                            </div>
                            <button type="button" title="Cerrar: pasa a alertas pasadas" aria-label="Cerrar alerta"
                                onClick={() => closeAlert(alert)} className="px-1 text-lg leading-none opacity-60 hover:opacity-100">×</button>
                        </div>
                    ))}
                {pastAlerts.length > 0 && (
                    <details className="rounded border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">
                        <summary className="cursor-pointer font-medium">Alertas pasadas: atendidas o cerradas ({pastAlerts.length})</summary>
                        <div className="mt-2 space-y-2">
                            {pastAlerts.map(alert => (
                                <div key={alertKey(alert)}>
                                    <span className="mr-2 font-semibold">{ALERT_LABELS[alert.code] ?? alert.code}</span>
                                    {alert.message}
                                    {alert.ips.length > 0 && <span className="ml-2 text-xs">[{alert.ips.join(', ')}]</span>}
                                    <div className="text-xs">{alertHandledBy(alert) ? describe(alertHandledBy(alert)) : 'Cerrada en este navegador.'}</div>
                                </div>
                            ))}
                        </div>
                    </details>
                )}
            </section>

            <section className="mb-6">
                <h2 className="mb-1 text-lg font-semibold">Eventos: intentos bloqueados</h2>
                <p className="mb-2 text-xs text-gray-500">Cada vez que alguien quiso entrar al examen desde fuera del laboratorio o desde una segunda computadora.</p>
                {events.length === 0
                    ? <div className="text-sm text-gray-500">No hay intentos pendientes.</div>
                    : eventsTable(events)}
                {pastEvents.length > 0 && (
                    <details className="mt-2 rounded border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">
                        <summary className="cursor-pointer font-medium">Intentos pasados, ya atendidos ({pastEvents.length})</summary>
                        <div className="mt-2">{eventsTable(pastEvents)}</div>
                    </details>
                )}
            </section>

            <section className="mb-6">
                <h2 className="mb-1 text-lg font-semibold">Computadora de cada estudiante</h2>
                <p className="mb-2 text-xs text-gray-500">Cada estudiante queda ligado a la primera computadora (navegador) desde la que abrió el examen. Si pidió cambiar de computadora, presiona "Permitir otra computadora": la siguiente que abra el examen queda como la suya y la anterior queda bloqueada.</p>
                {monitor.sessions.length === 0
                    ? <div className="text-sm text-gray-500">Nadie abrió el examen todavía.</div>
                    : (
                        <table className="table-auto w-full border-collapse text-sm">
                            <thead className="bg-gray-700 text-white">
                                <tr>
                                    <th className="px-4 py-2 text-left">Usuario</th>
                                    <th className="px-4 py-2 text-left">IP</th>
                                    <th className="px-4 py-2">Desde</th>
                                    <th className="px-4 py-2">Última actividad</th>
                                    <th className="px-4 py-2"></th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {monitor.sessions.map(session => (
                                    <tr key={session.userId}>
                                        <td className="px-4 py-2">{session.userId}</td>
                                        <td className="px-4 py-2">{session.ip}</td>
                                        <td className="px-4 py-2 text-center">{formatTime(session.startedAt)}</td>
                                        <td className="px-4 py-2 text-center">{formatTime(session.lastSeen)}</td>
                                        <td className="px-4 py-2 text-right">
                                            <button type="button" disabled={releasing === session.userId} onClick={() => release(session.userId)}
                                                className={ACTION_BUTTON}>
                                                Permitir otra computadora
                                            </button>
                                            <button type="button" onClick={() => logOut(session.userId)}
                                                className={`ml-2 ${ACTION_BUTTON}`}>
                                                Cerrar todas sus sesiones
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
            </section>

            <h2 className="mb-1 text-lg font-semibold">Historial de actividad</h2>
            <p className="mb-2 text-xs text-gray-500">Todo lo que hizo cada participante durante el examen, por IP. No indica quién está conectado ahora: eso está en &quot;Computadora de cada estudiante&quot;.</p>

            <label className="mb-2 inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={onlyFlagged} onChange={() => setOnlyFlagged(value => !value)} />
                Solo participantes con alertas
            </label>

            <table className="table-auto w-full border-collapse">
                <thead className="bg-gray-700 text-white">
                    <tr>
                        <th className="px-4 py-2 text-left">Usuario</th>
                        <th className="px-4 py-2 text-left">Alertas</th>
                        <th className="px-4 py-2 text-left">IP</th>
                        <th className="px-4 py-2">Logins</th>
                        <th className="px-4 py-2">Envíos</th>
                        <th className="px-4 py-2">Primera vez</th>
                        <th className="px-4 py-2">Última vez</th>
                    </tr>
                </thead>
                <tbody className="bg-white">
                    {participants.map(participant => {
                        const rows = participant.ips.length > 0 ? participant.ips : [null];
                        const flagged = alerts.some(alert => !alertHandledBy(alert)
                            && alert.userIds.some(userId => userId.toLowerCase() === participant.userId.toLowerCase()));
                        return rows.map((usage, index) => (
                            <tr key={`${participant.userId}-${usage?.ip ?? 'none'}`} className={`border-b ${flagged ? 'bg-red-50' : ''}`}>
                                {index === 0 && (
                                    <>
                                        <td rowSpan={rows.length} className="px-4 py-2 align-top text-sm">
                                            <div className="font-medium">{participant.userId}</div>
                                            {participant.nick !== participant.userId && <div className="text-xs text-gray-500">{participant.nick}</div>}
                                            {lastActionOf(participant.userId) && <div className="text-xs text-gray-500">{describe(lastActionOf(participant.userId))}</div>}
                                        </td>
                                        <td rowSpan={rows.length} className="px-4 py-2 align-top text-xs">
                                            {participant.alertCodes.map(code => (
                                                <span key={code} className="mr-1 mb-1 inline-block rounded bg-red-100 px-2 py-0.5 text-red-800">{ALERT_LABELS[code] ?? code}</span>
                                            ))}
                                        </td>
                                    </>
                                )}
                                {usage ? (
                                    <>
                                        <td className="px-4 py-2 text-sm">
                                            {usage.ip}
                                            {usage.isLab && <span className="ml-2 rounded bg-green-100 px-1 text-xs text-green-800">lab</span>}
                                        </td>
                                        <td className="px-4 py-2 text-center text-sm">{usage.logins}</td>
                                        <td className="px-4 py-2 text-center text-sm">{usage.submissions}</td>
                                        <td className="px-4 py-2 text-center text-sm">{formatTime(usage.firstSeen)}</td>
                                        <td className="px-4 py-2 text-center text-sm">{formatTime(usage.lastSeen)}</td>
                                    </>
                                ) : (
                                    <td colSpan={5} className="px-4 py-2 text-sm text-gray-400">Sin actividad todavía</td>
                                )}
                            </tr>
                        ));
                    })}
                </tbody>
            </table>
            {participants.length === 0 && <div className="my-4 text-center text-gray-500">No hay participantes para mostrar.</div>}
        </div>
    );
}
