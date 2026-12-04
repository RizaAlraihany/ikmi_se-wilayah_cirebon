"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ImageIcon, X } from "lucide-react";
import Image from "next/image";

import { StrukturCard, type StrukturCardMember } from "./struktur-card";

export type DepartmentData = {
  id: string;
  code: string;
  name: string;
  description: string;
  memberCount: number;
  photoUrl?: string | null;
  isLogo?: boolean;
  users: StrukturCardMember[];
};

const rosterCollator = new Intl.Collator('id-ID', { numeric: true, sensitivity: 'base' })

function positionRank(positionName: string, isBph: boolean) {
  const title = positionName.trim().toLocaleLowerCase('id-ID')
  if (isBph) {
    if (/^ketua\b/.test(title)) return 0
    if (/^wakil\s+ketua\b/.test(title)) return 1
    if (/^sekretaris\b/.test(title)) return 2
    if (/^bendahara\b/.test(title)) return 3
  } else {
    if (/^(ketua|kepala|koordinator)\b/.test(title)) return 0
    if (/^sekretaris\b/.test(title)) return 1
    if (/^anggota\b/.test(title)) return 2
  }
  return null
}

function orderOfficers(users: StrukturCardMember[], isBph: boolean) {
  return users.map((member, index) => ({ member, index, rank: positionRank(member.positionName, isBph) }))
    .sort((left, right) => {
      if (left.rank === null && right.rank === null) return left.index - right.index
      if (left.rank === null) return 1
      if (right.rank === null) return -1
      return left.rank - right.rank
        || rosterCollator.compare(left.member.positionName, right.member.positionName)
        || rosterCollator.compare(left.member.name, right.member.name)
        || left.index - right.index
    }).map(({ member }) => member)
}

type DepartmentGridProps = {
  leadDepartment: DepartmentData | null;
  departments: DepartmentData[];
};

function DepartmentImage({
  department,
  priority = false,
}: {
  department: DepartmentData;
  priority?: boolean;
}) {
  if (!department.photoUrl) {
    return (
      <div
        className="structure-unit-placeholder"
        aria-label={`Dokumentasi ${department.name} belum tersedia`}
      >
        <ImageIcon aria-hidden="true" />
        <span>{department.code || "IKMI"}</span>
      </div>
    );
  }

  return (
    <Image
      src={department.photoUrl}
      alt={`${department.isLogo ? "Logo" : "Dokumentasi"} ${department.name}`}
      fill
      priority={priority}
      sizes="(max-width: 767px) 90vw, (max-width: 1199px) 42vw, 340px"
      className="structure-unit-image"
    />
  );
}

function UnitButton({
  department,
  lead = false,
  onOpen,
}: {
  department: DepartmentData;
  lead?: boolean;
  onOpen: (button: HTMLButtonElement) => void;
}) {
  return (
    <button
      type="button"
      className={`structure-unit-card${lead ? " structure-unit-card--lead" : ""}`}
      onClick={(event) => onOpen(event.currentTarget)}
      aria-label={`Lihat pengurus ${department.name}`}
    >
      <div className={`structure-unit-photo${department.isLogo ? " structure-unit-photo--logo" : ""}`}>
        <DepartmentImage department={department} priority={lead} />
      </div>

      <div className="structure-unit-caption">
        <div className="min-w-0 flex-1 text-left">
          {lead ? (
            <span className="structure-unit-meta">
              {department.memberCount} Pengurus
            </span>
          ) : null}
          <h2 title={department.name}>{department.name}</h2>
        </div>

        <span className="structure-unit-arrow" aria-hidden="true">
          <ArrowRight />
        </span>
      </div>
    </button>
  );
}

export function DepartmentGrid({
  leadDepartment,
  departments,
}: DepartmentGridProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const activeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLElement>(null);

  const allDepartments = leadDepartment
    ? [leadDepartment, ...departments]
    : departments;

  const selectedDept = allDepartments.find(
    (department) => department.id === selectedDeptId,
  );

  useEffect(() => {
    if (!selectedDeptId) return;

    const previousOverflow = document.body.style.overflow;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedDeptId(null);
        window.requestAnimationFrame(() => activeTriggerRef.current?.focus());
      }
      if (event.key === "Tab" && modalRef.current) {
        const controls = Array.from(modalRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]'));
        const first = controls[0];
        const last = controls.at(-1);
        if (first && last && (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    };

    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [selectedDeptId]);

  const openDepartment =
    (departmentId: string) => (button: HTMLButtonElement) => {
      activeTriggerRef.current = button;
      setSelectedDeptId(departmentId);
    };

  const closeDepartment = () => {
    setSelectedDeptId(null);
    window.requestAnimationFrame(() => activeTriggerRef.current?.focus());
  };

  return (
    <>
      <div className="structure-chart">
        {leadDepartment ? (
          <div className="structure-chart-lead">
            <UnitButton
              department={leadDepartment}
              lead
              onOpen={openDepartment(leadDepartment.id)}
            />
          </div>
        ) : null}

        <div
          className={`structure-chart-departments${
            leadDepartment ? " structure-chart-departments--connected" : ""
          }`}
        >
          {departments.map((department) => (
            <div className="structure-chart-node" key={department.id}>
              <UnitButton
                department={department}
                onOpen={openDepartment(department.id)}
              />
            </div>
          ))}
        </div>
      </div>

      {selectedDept ? (
        <div
          className="structure-modal-backdrop"
          role="presentation"
          onMouseDown={closeDepartment}
        >
          <section
            ref={modalRef}
            className="structure-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="structure-modal-title"
            aria-describedby="structure-modal-description"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <span className="structure-modal-handle" aria-hidden="true" />

            <header className="structure-modal-header">
              <div className="structure-modal-heading">
                <p>Struktur Anggota</p>
                <h2 id="structure-modal-title">{selectedDept.name}</h2>
                <span id="structure-modal-description">
                  {selectedDept.memberCount} pengurus ·{" "}
                  {selectedDept.description}
                </span>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                className="structure-modal-close"
                onClick={closeDepartment}
                aria-label="Tutup detail departemen"
              >
                <X aria-hidden="true" />
              </button>
            </header>

            <div className="structure-modal-members">
              {orderOfficers(selectedDept.users, selectedDept.id === leadDepartment?.id).map((user, index) => (
                <StrukturCard
                  key={user.id}
                  member={{
                    ...user,
                    unitName: selectedDept.name,
                  }}
                  priority={index < 2}
                />
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
