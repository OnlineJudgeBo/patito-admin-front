import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiService } from '../../services/apiService';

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

const formatTime = (value) => new Date(value).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function ExamMonitorPage() {
    const { contestId } = useParams();
    const [monitor, setMonitor] = useState(null);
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
            .catch(() => setError('No se pudo liberar la sesión.'))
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
        const rows = [['Tipo', 'Usuario', 'IP', 'Detalle', 'Cantidad', 'Primera vez', 'Última vez']];
        monitor.events.forEach(event => rows.push([
            'Intento bloqueado', event.userId || 'sin sesión', event.ip, EVENT_REASONS[event.reason] ?? event.reason,
            event.attempts, formatDateTime(event.firstAt), formatDateTime(event.lastAt),
        ]));
        if (monitor.labIps.length > 0) {
            monitor.participants.forEach(participant => participant.ips
                .filter(usage => !usage.isLab)
                .forEach(usage => rows.push([
                    'Actividad fuera del laboratorio', participant.userId, usage.ip,
                    `${usage.logins} logins, ${usage.submissions} envíos`, usage.logins + usage.submissions,
                    formatDateTime(usage.firstSeen), formatDateTime(usage.lastSeen),
                ])));
        }
        monitor.alerts.forEach(alert => rows.push([
            `Alerta: ${ALERT_LABELS[alert.code] ?? alert.code}`, alert.userIds.join(', '), alert.ips.join(', '), alert.message, '', '', '',
        ]));
        downloadCsv(`examen-${contestId}-reporte.csv`, rows);
    };

    if (error && !monitor) {
        return <div className="p-4 text-red-600">{error}</div>;
    }

    if (!monitor) {
        return <div className="p-4 text-center">Cargando...</div>;
    }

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
                        {monitor.labIps.length > 0 && <> · Laboratorio: <span className="font-mono">{monitor.labIps.join(', ')}</span></>}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <a href={`/admin/contests/${contestId}/machines`} className="text-sm font-semibold text-blue-600">Máquinas</a>
                    <a href={`/admin/contests/${contestId}/similarity`} className="text-sm font-semibold text-blue-600">Similitud</a>
                    <button type="button" onClick={downloadReport} className="rounded bg-gray-700 px-3 py-1 text-sm text-white hover:bg-gray-800">Descargar reporte (CSV)</button>
                    <button type="button" onClick={load} className="rounded bg-gray-200 px-3 py-1 text-sm hover:bg-gray-300">Actualizar ahora</button>
                </div>
            </div>

            {error && <div className="mb-2 text-sm text-red-600">{error}</div>}
            {notice && <div className="mb-2 text-sm text-green-700">{notice}</div>}

            <p className="mb-3 text-xs text-gray-500">
                La IP es un indicio, no una prueba: se marca actividad desde IP distintas con 5 minutos o menos de diferencia. Los datos móviles cambian de IP y un laboratorio comparte una sola IP pública.
                {' '}El código similar sale de la última corrida del anti-plagio (página Similitud).
            </p>

            <section className="mb-6 space-y-2">
                {monitor.alerts.length === 0
                    ? <div className="rounded border border-green-300 bg-green-50 p-3 text-green-800">Sin alertas.</div>
                    : monitor.alerts.map((alert, index) => (
                        <div key={index} className={`rounded border p-3 ${SEVERITY_STYLES[alert.severity] ?? SEVERITY_STYLES.medium}`}>
                            <span className="mr-2 font-semibold">{ALERT_LABELS[alert.code] ?? alert.code}</span>
                            {alert.message}
                            {alert.ips.length > 0 && <span className="ml-2 font-mono text-xs">[{alert.ips.join(', ')}]</span>}
                        </div>
                    ))}
            </section>

            <section className="mb-6">
                <h2 className="mb-1 text-lg font-semibold">Eventos: intentos bloqueados</h2>
                <p className="mb-2 text-xs text-gray-500">Cada vez que alguien quiso entrar al examen desde fuera del laboratorio o desde una segunda computadora.</p>
                {monitor.events.length === 0
                    ? <div className="text-sm text-gray-500">Nadie fue bloqueado.</div>
                    : (
                        <table className="table-auto w-full border-collapse text-sm">
                            <thead className="bg-gray-100">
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
                            <tbody>
                                {monitor.events.map(event => (
                                    <tr key={`${event.userId}-${event.ip}-${event.reason}`} className="border-b bg-red-50">
                                        <td className="px-4 py-2">{event.userId || <span className="text-gray-500">sin sesión</span>}</td>
                                        <td className="px-4 py-2 font-mono">{event.ip}</td>
                                        <td className="px-4 py-2">{EVENT_REASONS[event.reason] ?? event.reason}</td>
                                        <td className="px-4 py-2 text-center font-semibold">{event.attempts}</td>
                                        <td className="px-4 py-2 text-center">{formatTime(event.firstAt)}</td>
                                        <td className="px-4 py-2 text-center">{formatTime(event.lastAt)}</td>
                                        <td className="px-4 py-2 text-right">
                                            {event.userId && event.device && (
                                                <button type="button" onClick={() => logOut(event.userId, event.device)}
                                                    className="rounded border border-red-300 px-3 py-1 text-red-700 hover:bg-red-100">
                                                    Cerrar sesión de esa PC
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
            </section>

            <section className="mb-6">
                <h2 className="mb-1 text-lg font-semibold">Computadora de cada estudiante</h2>
                <p className="mb-2 text-xs text-gray-500">Cada estudiante queda ligado a la primera computadora (navegador) desde la que abrió el examen. Si cambió de máquina, libéralo y entrará desde la nueva; la anterior queda bloqueada.</p>
                {monitor.sessions.length === 0
                    ? <div className="text-sm text-gray-500">Nadie abrió el examen todavía.</div>
                    : (
                        <table className="table-auto w-full border-collapse text-sm">
                            <thead className="bg-gray-100">
                                <tr>
                                    <th className="px-4 py-2 text-left">Usuario</th>
                                    <th className="px-4 py-2 text-left">IP</th>
                                    <th className="px-4 py-2">Desde</th>
                                    <th className="px-4 py-2">Última actividad</th>
                                    <th className="px-4 py-2"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {monitor.sessions.map(session => (
                                    <tr key={session.userId} className="border-b">
                                        <td className="px-4 py-2">{session.userId}</td>
                                        <td className="px-4 py-2 font-mono">{session.ip}</td>
                                        <td className="px-4 py-2 text-center">{formatTime(session.startedAt)}</td>
                                        <td className="px-4 py-2 text-center">{formatTime(session.lastSeen)}</td>
                                        <td className="px-4 py-2 text-right">
                                            <button type="button" disabled={releasing === session.userId} onClick={() => release(session.userId)}
                                                className="rounded border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50 disabled:opacity-50">
                                                Liberar
                                            </button>
                                            <button type="button" onClick={() => logOut(session.userId)}
                                                className="ml-2 rounded border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50">
                                                Cerrar todas sus sesiones
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
            </section>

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
                        const flagged = participant.alertCodes.length > 0;
                        return rows.map((usage, index) => (
                            <tr key={`${participant.userId}-${usage?.ip ?? 'none'}`} className={`border-b ${flagged ? 'bg-red-50' : ''}`}>
                                {index === 0 && (
                                    <>
                                        <td rowSpan={rows.length} className="px-4 py-2 align-top text-sm">
                                            <div className="font-medium">{participant.userId}</div>
                                            {participant.nick !== participant.userId && <div className="text-xs text-gray-500">{participant.nick}</div>}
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
                                        <td className="px-4 py-2 font-mono text-sm">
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
