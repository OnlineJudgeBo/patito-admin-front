import { Separator } from "@/components/ui/separator";
import { useToast } from "@/components/ui/use-toast";
import { ErrorMessage, Field, Form, Formik } from 'formik';
import { useAtom } from "jotai";
import { useNavigate } from "react-router-dom";
import * as Yup from 'yup';
import '../../components/CKEditor/ckeditor.css';
import { apiService } from '../../services/apiService.js';
import { fixTimeFormat, parseJSON } from '../../utils/Utils';
import CkeditorComponent from "./CkeditorComponent";
import ExamFields from "./ExamFields";
import ContestTrackField from "./ContestTrackField";
import OfficialPdfUpload from "./OfficialPdfUpload";
import LanguageListComponent from "./LanguageListComponent";

import ManualUserAddComponent from "./User/ManualUserAddComponent.jsx";
import UserListComponent from "./User/UserListComponent.jsx";

import { problemSelectAtom, userSelectAtom } from "../../context/manager";
import ManualProblemAddComponent from "./Problem/ManualProblemAddComponent";
import ProblemListComponent from "./Problem/ProblemListComponent";

const getCurrentTime = () => {
    const now = new Date();
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
};

const CreateContestPage = () => {
    const [selectedUsers, setSelectedUsers] = useAtom(userSelectAtom);
    const [selectedProblems, setSelectedProblems] = useAtom(problemSelectAtom);
    const { toast } = useToast()
    const navigate = useNavigate();
    const today = new Date();
    const currentDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const initialValues = {
        title: '',
        description: '',
        isOfficial: false,
        isHidden: false,
        isExam: false,
        obi: false,
        track: 'GENERAL',
        examLabIps: '',
        startDate: currentDate,
        startTime: getCurrentTime(),
        endDate: currentDate,
        endTime: '23:59',
        isPrivate: '',
        users: '',
        selectedUser: [],
        selectedProblem: [],
        selectedLanguages: [],
        manualUserList: ""
    }

    const validationSchema = Yup.object().shape({
        title: Yup.string().required('Nombre del concurso requerido').max(255, 'Máximo 255 caracteres'),
        startDate: Yup.date().required('Fecha de inicio requerida'),
        startTime: Yup.string().required('Hora de inicio requerida'),
        endDate: Yup.date().required('Fecha de fin requerida'),
        endTime: Yup.string().required('Hora de fin requerida'),
        //selectedProblem: Yup.string().min(2).required('Seleccione mínimamente un problema.'),
    });

    const Submit = async (values) => {
        const endDate = values.isOfficial ? values.startDate : values.endDate;
        const endTime = values.isOfficial ? values.startTime : values.endTime;
        const payload = {
            ...values,
            startDate: values.startDate + " " + fixTimeFormat(values.startTime),
            endDate: endDate + " " + fixTimeFormat(endTime),
            selectedProblem: selectedProblems,
            selectedUser: parseJSON(values.selectedUser),
            selectedLanguages: parseJSON(values.selectedLanguages),
            isPrivate: values.isPrivate == 1 ? true : false
        };

        if (payload.isPrivate) {
            payload.manualUserList = selectedUsers.map(user => user.userId).join(",")
        }

        return apiService.create('contests', payload).then(() => {
            toast({
                description: 'Contest agregado.',
            })
            setSelectedUsers("");
            setSelectedProblems("");
            setTimeout(() => {
                navigate('/admin/contests');
            }, 2000);
        }).catch((error) => {
            toast({
                variant: "destructive",
                title: "Error al crear el contest",
                description: error?.response?.data?.message ?? "Error al crear el contest, revise todos los campos.",
            })
        })
    };

    return (
        <>
            <Formik
                initialValues={initialValues}
                validationSchema={validationSchema}
                onSubmit={Submit}
            >
                {formik => (
                    <Form>
                        <div className="flex divide-x divide-gray-200 w-full">
                            <div className="w-full p-4">
                                <h1 className="text-3xl font-bold mb-10">Crear Concurso</h1>
                                <div className="mb-4">
                                    <label htmlFor="title" className="block text-sm font-medium text-gray-700">Nombre del Concurso</label>
                                    <Field type="text" id="title" name="title" placeholder="Ingrese el nombre del concurso" className="mt-1 p-2 border border-gray-300 rounded-md w-full" />
                                    <ErrorMessage name="title" component="div" className="text-red-500 text-sm mt-1" />
                                </div>

                                <div className="mb-4">
                                    <label htmlFor="isPrivate" className="inline-flex relative items-center cursor-pointer">
                                        <Field
                                            type="checkbox"
                                            id="isPrivate"
                                            name="isPrivate"
                                            className="sr-only peer"
                                            checked={formik.values.isPrivate}
                                            onChange={() => formik.setFieldValue('isPrivate', !formik.values.isPrivate)}
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-600"></div>
                                        <span className="ml-3 text-sm font-medium text-gray-900 dark:text-gray-300">¿Es Concurso Privado?</span>
                                    </label>
                                </div>

                                <div className="mb-4">
                                    <label htmlFor="isHidden" className="inline-flex relative items-center cursor-pointer">
                                        <Field
                                            type="checkbox"
                                            id="isHidden"
                                            name="isHidden"
                                            className="sr-only peer"
                                            checked={formik.values.isHidden}
                                            onChange={() => formik.setFieldValue('isHidden', !formik.values.isHidden)}
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-600"></div>
                                        <span className="ml-3 text-sm font-medium text-gray-900 dark:text-gray-300">¿Oculto? (no aparece en las listas, solo se entra con el link)</span>
                                    </label>
                                </div>

                                <div className="mb-4">
                                    <label htmlFor="isOfficial" className="inline-flex relative items-center cursor-pointer">
                                        <Field
                                            type="checkbox"
                                            id="isOfficial"
                                            name="isOfficial"
                                            className="sr-only peer"
                                            checked={formik.values.isOfficial}
                                            onChange={() => formik.setFieldValue('isOfficial', !formik.values.isOfficial)}
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-600"></div>
                                        <span className="ml-3 text-sm font-medium text-gray-900 dark:text-gray-300">¿Es Concurso Oficial Ej Div1, Div2?</span>
                                    </label>
                                </div>


                                <div className="mb-4">
                                    <label htmlFor="obi" className="inline-flex items-center gap-2 text-sm font-medium text-gray-900">
                                        <input id="obi" type="checkbox" checked={formik.values.obi}
                                            onChange={() => formik.setFieldValue('obi', !formik.values.obi)} />
                                        ¿Es por puntos? (estilo IOI/OBI)
                                    </label>
                                    <p className="mt-1 text-xs text-gray-500">Se evalúan todos los casos y el ranking suma el mejor puntaje de cada problema.</p>
                                </div>
                                <ContestTrackField />
<ExamFields formik={formik} />

                                <CkeditorComponent setFieldValue={formik.setFieldValue} valueElement="" />

                                <div className="flex mb-4 space-x-4">
                                    <div className="w-1/2">
                                        <label htmlFor="startDate" className="block text-sm font-medium text-gray-700">Fecha de Inicio</label>
                                        <Field
                                            type="date"
                                            id="startDate"
                                            name="startDate"
                                            placeholder="Ingrese la fecha de inicio"
                                            className="mt-1 p-2 border border-gray-300 rounded-md w-full disabled:bg-gray-100 disabled:text-gray-500" />
                                        <ErrorMessage name="startDate" component="div" className="text-red-500 text-sm mt-1" />
                                    </div>

                                    <div className="w-1/2">
                                        <div className="flex items-center justify-between">
                                            <label htmlFor="startTime" className="block text-sm font-medium text-gray-700">Hora de Inicio</label>
                                            <button
                                                type="button"
                                                onClick={() => formik.setFieldValue('startTime', getCurrentTime())}
                                                className="text-sm font-medium text-blue-600 hover:text-blue-800"
                                            >
                                                Usar hora actual
                                            </button>
                                        </div>
                                        <Field
                                            type="time"
                                            id="startTime"
                                            name="startTime"
                                            aria-describedby="startTimeHint"
                                            className="mt-1 p-2 border border-gray-300 rounded-md w-full disabled:bg-gray-100 disabled:text-gray-500" />
                                        <p id="startTimeHint" className="mt-1 text-xs text-gray-500">Formato de 24 horas.</p>
                                        <ErrorMessage name="startTime" component="div" className="text-red-500 text-sm mt-1" />
                                    </div>
                                </div>

                                {!formik.values.isOfficial && (
                                <div className="flex mb-4 space-x-4">
                                    <div className="w-1/2">
                                        <label htmlFor="endDate" className="block text-sm font-medium text-gray-700">Fecha de Fin</label>
                                        <Field
                                            type="date"
                                            id="endDate"
                                            name="endDate"
                                            placeholder="Ingrese la fecha de fin"
                                            className="mt-1 p-2 border border-gray-300 rounded-md w-full disabled:bg-gray-100 disabled:text-gray-500" />
                                        <ErrorMessage name="endDate" component="div" className="text-red-500 text-sm mt-1" />
                                    </div>
                                    <div className="w-1/2">
                                        <label htmlFor="endTime" className="block text-sm font-medium text-gray-700">Hora de Fin</label>
                                        <Field
                                            type="time"
                                            id="endTime"
                                            name="endTime"
                                            placeholder="Ingrese la hora de fin"
                                            className="mt-1 p-2 border border-gray-300 rounded-md w-full disabled:bg-gray-100 disabled:text-gray-500" />
                                        <ErrorMessage name="endTime" component="div" className="text-red-500 text-sm mt-1" />
                                    </div>
                                </div>
                                )}
                                {formik.values.isOfficial && (
                                    <>
                                        <p className="mb-4 text-xs text-gray-500">Concurso oficial: queda abierto para práctica sin fecha de cierre.</p>
                                        <OfficialPdfUpload title={formik.values.title} />
                                    </>
                                )}
                                <LanguageListComponent setFieldValue={formik.setFieldValue} userSelectedList={[]} />
                            </div>

                            <div className="w-3/5">
                                <div className="flex divide-x divide-gray-200 w-full">
                                    <div className="w-full p-4">
                                        <h1 className="text-3xl font-bold mb-10">Agregar problemas</h1>
                                        <div className="mb-2">
                                            <ManualProblemAddComponent />
                                            <Separator />
                                            <ProblemListComponent />
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="w-3/5">
                                {formik.values.isPrivate === true && (
                                    <>
                                        <div className="flex divide-x divide-gray-200 w-full">
                                            <div className="w-full p-4">
                                                <h1 className="text-3xl font-bold mb-10">Agregar usuarios</h1>
                                                <div className="mb-2">
                                                    <ManualUserAddComponent />
                                                    <Separator />
                                                    <UserListComponent />
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>

                        </div>
                        <button
                            type="submit"
                            disabled={formik.isSubmitting}
                            className="bg-blue-500 text-white px-4 py-2 rounded-md hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed">
                            {formik.isSubmitting ? 'Guardando...' : 'Guardar'}
                        </button>
                    </Form>
                )}
            </Formik>
        </>
    );
};

export default CreateContestPage;
