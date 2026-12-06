"use client";

import { useCallback, useEffect, useState } from "react";
import { Car, Edit3, Plus } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobileBottomSheet, MobilePageHeader } from "@/components/mobile/MobilePrimitives";

interface VehicleRow {
  id: string;
  registrationNumber: string;
  makeModel: string;
  vehicleType: string;
  vehicleCategory: string;
  status: string;
  gpsTrackerId?: string | null;
  trackerProvider?: string | null;
  maintenanceNotes?: string | null;
  isActive: boolean;
  assignedInstructor?: { id: string; user: { fullName: string } } | null;
}

interface InstructorOption {
  id: string;
  user: { fullName: string };
  isActive: boolean;
}

export function MobileAdminVehicles() {
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [instructors, setInstructors] = useState<InstructorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    registrationNumber: "",
    makeModel: "",
    vehicleType: "Hatchback",
    vehicleCategory: "LMV",
    gpsTrackerId: "",
  });

  const [editTarget, setEditTarget] = useState<VehicleRow | null>(null);
  const [editForm, setEditForm] = useState({
    makeModel: "",
    vehicleType: "",
    vehicleCategory: "LMV",
    assignedInstructorId: "",
    status: "AVAILABLE",
    gpsTrackerId: "",
    trackerProvider: "",
    maintenanceNotes: "",
    isActive: true,
  });

  const fetchAll = useCallback(async () => {
    const [vRes, iRes] = await Promise.all([
      fetch("/api/admin/vehicles"),
      fetch("/api/admin/instructors"),
    ]);
    if (!vRes.ok) throw new Error("Failed to fetch vehicles.");
    const vList = ((await vRes.json()) as { vehicles: VehicleRow[] }).vehicles;
    const iList = iRes.ok
      ? ((await iRes.json()) as { instructors: InstructorOption[] }).instructors.filter(
          (i) => i.isActive
        )
      : [];
    return { vList, iList };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { vList, iList } = await fetchAll();
      setVehicles(vList);
      setInstructors(iList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(({ vList, iList }) => {
        if (!active) return;
        setVehicles(vList);
        setInstructors(iList);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  function openEdit(v: VehicleRow) {
    setActionError(null);
    setEditTarget(v);
    setEditForm({
      makeModel: v.makeModel,
      vehicleType: v.vehicleType,
      vehicleCategory: v.vehicleCategory,
      assignedInstructorId: v.assignedInstructor?.id ?? "",
      status: v.status,
      gpsTrackerId: v.gpsTrackerId ?? "",
      trackerProvider: v.trackerProvider ?? "",
      maintenanceNotes: v.maintenanceNotes ?? "",
      isActive: v.isActive,
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setActionError(null);
    setActionSuccess(null);
    const res = await fetch(`/api/admin/vehicles/${editTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        makeModel: editForm.makeModel,
        vehicleType: editForm.vehicleType,
        vehicleCategory: editForm.vehicleCategory,
        assignedInstructorId: editForm.assignedInstructorId || null,
        status: editForm.status,
        gpsTrackerId: editForm.gpsTrackerId || null,
        trackerProvider: editForm.trackerProvider || null,
        maintenanceNotes: editForm.maintenanceNotes || null,
        isActive: editForm.isActive,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setActionError(json.error ?? "Failed to update vehicle.");
      return;
    }
    setEditTarget(null);
    setActionSuccess("Vehicle updated.");
    await load();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    const res = await fetch("/api/admin/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createForm),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setActionError(json.error ?? "Failed to create vehicle.");
      return;
    }
    setCreateOpen(false);
    setCreateForm({
      registrationNumber: "",
      makeModel: "",
      vehicleType: "Hatchback",
      vehicleCategory: "LMV",
      gpsTrackerId: "",
    });
    setActionSuccess("Vehicle added.");
    await load();
  }

  return (
    <div className="space-y-4" data-testid="mobile-admin-vehicles">
      <MobilePageHeader
        title="Vehicle Fleet"
        subtitle="Edit vehicles, GPS trackers, instructor assignments, and maintenance."
        action={
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setCreateOpen(true);
            }}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 veena-btn-primary text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Add Vehicle
          </button>
        }
      />

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#B83B37]">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-3.5 py-2.5 text-xs font-semibold text-[#102B50]">
          {actionSuccess}
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading fleet..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : vehicles.length === 0 ? (
        <EmptyState title="No Vehicles" description="Tap Add Vehicle above." />
      ) : (
        <div className="space-y-3">
          {vehicles.map((v) => (
            <div key={v.id} className="veena-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                    <Car className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#102B50]">{v.registrationNumber}</p>
                    <p className="text-xs text-[#4E607A]">
                      {v.makeModel} • {v.vehicleCategory}
                    </p>
                  </div>
                </div>
                <StatusBadge status={v.status} />
              </div>

              <div className="text-xs text-[#4E607A] space-y-0.5 bg-[#F0F5FC]/75 rounded-xl p-2.5">
                <p>
                  Instructor:{" "}
                  <span className="font-semibold text-[#102B50]">
                    {v.assignedInstructor?.user.fullName ?? "Unassigned"}
                  </span>
                </p>
                <p>
                  GPS Tracker:{" "}
                  <span className="font-semibold text-[#102B50]">
                    {v.gpsTrackerId ?? "Not linked"}
                  </span>
                </p>
                {v.maintenanceNotes && <p>Notes: {v.maintenanceNotes}</p>}
              </div>

              <button
                type="button"
                onClick={() => openEdit(v)}
                className="w-full min-h-[38px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Vehicle Details
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Full Vehicle Edit Sheet */}
      <MobileBottomSheet
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        title={`Edit ${editTarget?.registrationNumber ?? ""}`}
      >
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <input
            required
            placeholder="Make & Model"
            value={editForm.makeModel}
            onChange={(e) => setEditForm({ ...editForm, makeModel: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              placeholder="Type (Hatchback/Scooter)"
              value={editForm.vehicleType}
              onChange={(e) => setEditForm({ ...editForm, vehicleType: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
            <select
              value={editForm.vehicleCategory}
              onChange={(e) => setEditForm({ ...editForm, vehicleCategory: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="LMV">LMV</option>
              <option value="TWO_WHEELER">Two-Wheeler</option>
              <option value="HEAVY">Heavy</option>
              <option value="LMV_MCWG">LMV + MCWG</option>
            </select>
          </div>
          <select
            value={editForm.status}
            onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="AVAILABLE">Available</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_TRAINING">In Training</option>
            <option value="MAINTENANCE">Maintenance</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <select
            value={editForm.assignedInstructorId}
            onChange={(e) =>
              setEditForm({ ...editForm, assignedInstructorId: e.target.value })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="">Unassigned Instructor</option>
            {instructors.map((i) => (
              <option key={i.id} value={i.id}>
                {i.user.fullName}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="GPS Tracker ID"
              value={editForm.gpsTrackerId}
              onChange={(e) => setEditForm({ ...editForm, gpsTrackerId: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
            <input
              placeholder="Tracker Provider"
              value={editForm.trackerProvider}
              onChange={(e) => setEditForm({ ...editForm, trackerProvider: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Maintenance notes"
            value={editForm.maintenanceNotes}
            onChange={(e) => setEditForm({ ...editForm, maintenanceNotes: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <label className="flex items-center gap-2 text-xs font-semibold text-[#102B50]">
            <input
              type="checkbox"
              checked={editForm.isActive}
              onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
              className="accent-[#1E5BB8]"
            />
            Vehicle Active in Fleet
          </label>
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Vehicle Changes
          </button>
        </form>
      </MobileBottomSheet>

      {/* Add Vehicle Sheet */}
      <MobileBottomSheet open={createOpen} onClose={() => setCreateOpen(false)} title="Add Training Vehicle">
        <form onSubmit={handleCreate} className="space-y-3">
          <input
            required
            placeholder="Registration No (e.g. KL-33-M-4821)"
            value={createForm.registrationNumber}
            onChange={(e) =>
              setCreateForm({ ...createForm, registrationNumber: e.target.value })
            }
            className="w-full px-3 py-2.5 veena-input text-sm uppercase"
          />
          <input
            required
            placeholder="Make & Model"
            value={createForm.makeModel}
            onChange={(e) => setCreateForm({ ...createForm, makeModel: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <select
            value={createForm.vehicleCategory}
            onChange={(e) => setCreateForm({ ...createForm, vehicleCategory: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="LMV">LMV (Car)</option>
            <option value="TWO_WHEELER">Two-Wheeler</option>
            <option value="HEAVY">Heavy</option>
          </select>
          <input
            placeholder="GPS Tracker ID (Optional)"
            value={createForm.gpsTrackerId}
            onChange={(e) => setCreateForm({ ...createForm, gpsTrackerId: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Vehicle
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
