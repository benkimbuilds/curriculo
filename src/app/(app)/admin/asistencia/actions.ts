"use server";

import { revalidatePath } from "next/cache";

import {
  deleteAttendanceCheckIn,
  recordManualAttendance,
  updateAttendanceCheckIn,
} from "@/modules/attendance/service";
import { getCurrentSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { AuthorizationDeniedError } from "@/shared/errors";

export type ManualAttendanceState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function recordManualAttendanceAction(
  _prev: ManualAttendanceState,
  formData: FormData,
): Promise<ManualAttendanceState> {
  const session = await getCurrentSession();
  if (!session) {
    return { status: "error", message: "Inicia sesión de nuevo para registrar la asistencia." };
  }

  const targetUserId = String(formData.get("userId") ?? "").trim();
  const branchId = String(formData.get("branchId") ?? "").trim();
  const attendanceDate = String(formData.get("attendanceDate") ?? "").trim();
  const time = String(formData.get("time") ?? "").trim() || null;

  if (!targetUserId) {
    return { status: "error", message: "Selecciona una persona de la lista." };
  }
  if (!branchId) {
    return { status: "error", message: "No se pudo identificar la sede." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) {
    return { status: "error", message: "Elige una fecha válida." };
  }
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return { status: "error", message: "Ingresa una hora válida (HH:MM) o déjala vacía." };
  }

  try {
    const organizationId = await resolveDefaultOrganizationId();
    const result = await recordManualAttendance({
      organizationId,
      actorUserId: session.user.id,
      branchId,
      targetUserId,
      attendanceDate,
      time,
    });
    revalidatePath("/admin/asistencia");
    revalidatePath("/admin");
    return {
      status: "success",
      message: result.alreadyRecorded
        ? `Asistencia de ${result.userName} actualizada.`
        : `Asistencia de ${result.userName} registrada.`,
    };
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) {
      return { status: "error", message: "No tienes permiso para registrar asistencias manuales." };
    }
    return {
      status: "error",
      message: error instanceof Error ? error.message : "No se pudo registrar la asistencia.",
    };
  }
}

export async function updateAttendanceCheckInAction(
  formData: FormData,
): Promise<ManualAttendanceState> {
  const session = await getCurrentSession();
  if (!session) {
    return { status: "error", message: "Inicia sesión de nuevo." };
  }

  const checkInId = String(formData.get("checkInId") ?? "").trim();
  const attendanceDate = String(formData.get("attendanceDate") ?? "").trim();
  const time = String(formData.get("time") ?? "").trim() || null;

  if (!checkInId) return { status: "error", message: "No se encontró el registro." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) {
    return { status: "error", message: "Elige una fecha válida." };
  }
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return { status: "error", message: "Ingresa una hora válida (HH:MM) o déjala vacía." };
  }

  try {
    const organizationId = await resolveDefaultOrganizationId();
    await updateAttendanceCheckIn({
      organizationId,
      actorUserId: session.user.id,
      checkInId,
      attendanceDate,
      time,
    });
    revalidatePath("/admin/asistencia");
    revalidatePath("/admin");
    return { status: "success", message: "Asistencia actualizada." };
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) {
      return { status: "error", message: "No tienes permiso para editar asistencias." };
    }
    return {
      status: "error",
      message: error instanceof Error ? error.message : "No se pudo actualizar la asistencia.",
    };
  }
}

export async function deleteAttendanceCheckInAction(
  checkInId: string,
): Promise<ManualAttendanceState> {
  const session = await getCurrentSession();
  if (!session) {
    return { status: "error", message: "Inicia sesión de nuevo." };
  }

  try {
    const organizationId = await resolveDefaultOrganizationId();
    await deleteAttendanceCheckIn({
      organizationId,
      actorUserId: session.user.id,
      checkInId,
    });
    revalidatePath("/admin/asistencia");
    revalidatePath("/admin");
    return { status: "success", message: "Asistencia eliminada." };
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) {
      return { status: "error", message: "No tienes permiso para borrar asistencias." };
    }
    return {
      status: "error",
      message: error instanceof Error ? error.message : "No se pudo eliminar la asistencia.",
    };
  }
}
