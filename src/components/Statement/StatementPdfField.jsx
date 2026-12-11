/* eslint-disable react/prop-types */
import { useState } from 'react';
import { apiService } from '../../services/apiService';

// Statement kept as the original PDF: upload one, or paste a link to it.
export default function StatementPdfField({ value, onChange }) {
    const [state, setState] = useState({ uploading: false, error: null });

    const upload = async (file) => {
        if (!file) return;
        const formData = new FormData();
        formData.append('file', file);
        setState({ uploading: true, error: null });
        try {
            onChange(await apiService.postFile('FileManager/cloud-storage', formData));
            setState({ uploading: false, error: null });
        } catch {
            setState({ uploading: false, error: 'No se pudo subir el PDF.' });
        }
    };

    return (
        <div className="mb-6 p-4 bg-white rounded-lg shadow-lg">
            <label htmlFor="statement-pdf" className="block text-xl font-semibold mb-2">Enunciado en PDF (opcional)</label>
            <p className="mb-2 text-sm text-gray-500">
                Para problemas que se dejan con su PDF original. Si lo pones, la descripción, la entrada y la salida pueden quedar vacías.
            </p>
            <input id="statement-pdf" type="url" placeholder="https://…" value={value ?? ''}
                onChange={(event) => onChange(event.target.value)}
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm" />
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <input type="file" accept="application/pdf" disabled={state.uploading}
                    onChange={(event) => upload(event.target.files[0])} />
                {state.uploading && <span>Subiendo…</span>}
                {value && <a className="text-indigo-600 underline" href={value} target="_blank" rel="noreferrer">Ver PDF</a>}
                {value && <button type="button" className="text-red-600 underline" onClick={() => onChange('')}>Quitar</button>}
            </div>
            {state.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
        </div>
    );
}
