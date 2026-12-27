import { useState } from "react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { apiService } from "../../services/apiService";

// The username is replaced at once by a placeholder ("Usuario oculto" everywhere); the user gets an email
// and, on their next login, must choose a new name before submitting again.
export function HideUserNameComponent({ userId }) {
    const { toast } = useToast();
    const [reason, setReason] = useState("");

    const hideName = async () => {
        try {
            await apiService.post(`users/${encodeURIComponent(userId)}/hide-name`, { reason });
            toast({ description: `Se ocultó ${userId} y se le envió un correo para que elija otro nombre.` });
            window.location.reload();
        } catch (error) {
            toast({ variant: "destructive", description: error?.response?.data?.message ?? "No se pudo ocultar el nombre." });
        }
    };

    if (userId.startsWith("oculto_")) {
        return <span className="text-xs">Esperando nombre nuevo</span>;
    }

    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="outline">Nombre no apropiado</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Ocultar el nombre "{userId}"</AlertDialogTitle>
                    <AlertDialogDescription>
                        Su nombre se reemplaza ya mismo por "Usuario oculto" en rankings y envíos, y no podrá enviar soluciones
                        hasta que elija uno nuevo. Le llega un correo explicándolo. Su cuenta y sus envíos no se borran.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <label className="text-sm font-medium" htmlFor={`hide-reason-${userId}`}>Motivo (opcional, se incluye en el correo)</label>
                <Textarea
                    id={`hide-reason-${userId}`}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={255}
                    rows={2}
                />
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={hideName}>Ocultar nombre</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
