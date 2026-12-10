"use client";

// Small shared cache for entities that many unrelated components need to
// join against by id (assigned employee name in a table row, client in a
// dropdown, service name in a filter). Fetched once when the dashboard
// mounts instead of every component re-fetching the same short list.

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Client, Employee, ServiceItem } from "./types";
import { getEmployees } from "./api/employees";
import { getClients } from "./api/clients";
import { getServices } from "./api/services";
import { useLiveSync } from "./live-sync";

interface DirectoryValue {
  employees: Employee[];
  clients: Client[];
  services: ServiceItem[];
  loading: boolean;
  employeeById: (id?: string) => Employee | undefined;
  clientById: (id?: string) => Client | undefined;
  refresh: () => void;
}

const DirectoryContext = createContext<DirectoryValue | null>(null);

export function useDirectory() {
  const ctx = useContext(DirectoryContext);
  if (!ctx) throw new Error("useDirectory must be used within DirectoryProvider");
  return ctx;
}

export function DirectoryProvider({ children }: { children: React.ReactNode }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useLiveSync(["directory", "employees", "clients", "services"], () => {
    setVersion((v) => v + 1);
  });

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([getEmployees(), getClients(), getServices()])
      .then(([eRes, cRes, sRes]) => {
        if (cancelled) return;
        if (eRes.status === "fulfilled") setEmployees(eRes.value);
        if (cRes.status === "fulfilled") setClients(cRes.value);
        if (sRes.status === "fulfilled") setServices(sRes.value);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  const value = useMemo<DirectoryValue>(
    () => ({
      employees,
      clients,
      services,
      loading,
      employeeById: (id) => employees.find((e) => e.id === id),
      clientById: (id) => clients.find((c) => c.id === id),
      refresh: () => {
        setLoading(true);
        setVersion((v) => v + 1);
      },
    }),
    [employees, clients, services, loading]
  );

  return <DirectoryContext.Provider value={value}>{children}</DirectoryContext.Provider>;
}
