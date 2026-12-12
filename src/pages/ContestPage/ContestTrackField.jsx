/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import { Field } from 'formik';
import { apiService } from '../../services/apiService';

// The category the site groups its official contests by (OBI, ICPC_BOLIVIA, ...): pick one already
// in use or write a new one.
export default function ContestTrackField() {
    const [tracks, setTracks] = useState(['GENERAL', 'OBI', 'ICPC_BOLIVIA']);

    useEffect(() => {
        apiService.get('contests?includePromoted=true')
            .then(contests => setTracks(known => [...new Set([...known, ...(contests ?? []).map(contest => contest.track).filter(Boolean)])]))
            .catch(() => {});
    }, []);

    return (
        <div className="mb-4">
            <label htmlFor="track" className="block text-sm font-medium text-gray-700">Categoría</label>
            <Field type="text" id="track" name="track" list="contest-tracks" maxLength={32}
                className="mt-1 p-2 border border-gray-300 rounded-md w-full" />
            <datalist id="contest-tracks">
                {tracks.map(track => <option key={track} value={track} />)}
            </datalist>
            <p className="mt-1 text-xs text-gray-500">Agrupa los concursos oficiales en el sitio. Elige una o escribe una nueva.</p>
        </div>
    );
}
