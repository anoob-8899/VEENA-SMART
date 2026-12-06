"use client";

import { useEffect, useState } from "react";
import { Car, Plus } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface VehicleRow {
  id: string;
  registrationNumber: string;
  makeModel: string;
  vehicleType: string;
  vehicleCategory: string;
  status: string;
  gpsTrackerId?: string | null;
  assignedInstructor?: { id: string; user: { fullName: string } } | null;
}

export default function AdminVehiclesPage() {
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    registrationNumber: "",
    makeModel: "",
    vehicleType: "Hatchback",
    vehicleCategory: "LMV",
    gpsTrackerId: "",
  });

  async function fetchVehicles() {
    const res = await fetch("/api/admin/vehicles");
    if (!res.ok) throw new Error("Failed to fetch vehicles.");
    const data = (await res.json()) as { vehicles: VehicleRow[] };
    return data.vehicles;
  }

  async function load() {
    setLoading(true);
    try {
      setVehicles(await fetchVehicles());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchVehicles()
      .then((data) => {
        if (active) setVehicles(data);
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
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setShowAdd(false);
      setForm({
        registrationNumber: "",
        makeModel: "",
        vehicleType: "Hatchback",
        vehicleCategory: "LMV",
        gpsTrackerId: "",
      });
      load();
    }
  }

  async function updateStatus(id: string, status: string) {
    await fetch(`/api/admin/vehicles/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Vehicle & Fleet Management</h1>
          <p className="text-sm text-[#4E607A]">
            Manage training vehicles, GPS/SOS tracker IDs, maintenance status, and availability.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-primary text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          Add Vehicle
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="veena-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            required
            placeholder="Reg No (e.g. KL-33-M-4821)"
            value={form.registrationNumber}
            onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          />
          <input
            required
            placeholder="Make & Model"
            value={form.makeModel}
            onChange={(e) => setForm({ ...form, makeModel: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          />
          <select
            value={form.vehicleCategory}
            onChange={(e) => setForm({ ...form, vehicleCategory: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          >
            <option value="LMV">LMV (Car)</option>
            <option value="TWO_WHEELER">Two-Wheeler</option>
            <option value="HEAVY">Heavy</option>
          </select>
          <input
            placeholder="GPS Tracker ID (e.g. TRK-VDS-01)"
            value={form.gpsTrackerId}
            onChange={(e) => setForm({ ...form, gpsTrackerId: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          />
          <button type="submit" className="px-4 py-2 veena-btn-primary text-xs font-semibold">
            Save Vehicle
          </button>
        </form>
      )}

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : vehicles.length === 0 ? (
        <EmptyState title="No Vehicles" description="Add your first training vehicle above." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {vehicles.map((v) => (
            <div key={v.id} className="veena-card veena-card-hover p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center">
                    <Car className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#102B50]">{v.registrationNumber}</h3>
                    <p className="text-xs text-[#4E607A]">{v.makeModel}</p>
                  </div>
                </div>
                <StatusBadge status={v.status} />
              </div>

              <div className="text-xs text-[#4E607A] space-y-1">
                <p>Category: <span className="font-semibold text-[#102B50]">{v.vehicleCategory}</span></p>
                <p>Instructor: <span className="font-semibold text-[#102B50]">{v.assignedInstructor?.user.fullName ?? "Unassigned"}</span></p>
                <p>GPS Tracker ID: <span className="font-semibold text-[#102B50]">{v.gpsTrackerId ?? "Not linked"}</span></p>
              </div>

              <select
                value={v.status}
                onChange={(e) => updateStatus(v.id, e.target.value)}
                className="w-full px-3 py-2 veena-input text-xs font-semibold"
              >
                <option value="AVAILABLE">Available</option>
                <option value="ASSIGNED">Assigned</option>
                <option value="IN_TRAINING">In Training</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
