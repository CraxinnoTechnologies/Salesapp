"use client";

import { useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";

import { setLeadStatusAction } from "../actions";
import { LeadStatus } from "@prisma/client";

export type KanbanLead = {
  id: string;
  status: LeadStatus;
  value: string | null;
  contactName: string | null;
  contactOrg: string | null;
  assignedToName: string | null;
};

const COLUMN_ORDER: LeadStatus[] = [
  LeadStatus.NEW,
  LeadStatus.CONTACTED,
  LeadStatus.QUALIFIED,
  LeadStatus.PROPOSAL,
  LeadStatus.NEGOTIATION,
  LeadStatus.WON,
  LeadStatus.LOST,
];

export function LeadsKanban({ leads }: { leads: KanbanLead[] }): React.ReactElement {
  const [items, setItems] = useState(leads);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));

  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const leadId = String(e.active.id);
    const target = e.over?.id as LeadStatus | undefined;
    if (!target || !COLUMN_ORDER.includes(target)) return;
    const lead = items.find((l) => l.id === leadId);
    if (!lead || lead.status === target) return;

    // Optimistic update
    setItems((prev) => prev.map((l) => (l.id === leadId ? { ...l, status: target } : l)));

    startTransition(async () => {
      try {
        await setLeadStatusAction(leadId, target);
      } catch (err) {
        console.error(err);
        // Roll back on failure
        setItems((prev) =>
          prev.map((l) => (l.id === leadId ? { ...l, status: lead.status } : l)),
        );
      }
    });
  };

  return (
    <div className="overflow-x-auto pb-4">
      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div className="flex gap-4">
          {COLUMN_ORDER.map((status) => (
            <Column key={status} status={status} leads={items.filter((l) => l.status === status)} />
          ))}
        </div>
        <DragOverlay>
          {activeId ? (
            <LeadCardPresentation
              lead={items.find((l) => l.id === activeId)!}
              dragging
            />
          ) : null}
        </DragOverlay>
      </DndContext>
      {isPending ? (
        <p className="mt-2 text-xs text-muted-foreground">Saving…</p>
      ) : null}
    </div>
  );
}

function Column({ status, leads }: { status: LeadStatus; leads: KanbanLead[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <div
      ref={setNodeRef}
      className={`flex w-72 shrink-0 flex-col rounded-md border bg-card transition-colors ${
        isOver ? "border-primary" : ""
      }`}
    >
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide">{status}</span>
        <span className="text-xs text-muted-foreground">{leads.length}</span>
      </div>
      <div className="flex min-h-32 flex-col gap-2 p-2">
        {leads.map((l) => (
          <LeadCard key={l.id} lead={l} />
        ))}
      </div>
    </div>
  );
}

function LeadCard({ lead }: { lead: KanbanLead }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={isDragging ? "opacity-30" : ""}>
      <LeadCardPresentation lead={lead} />
    </div>
  );
}

function LeadCardPresentation({
  lead,
  dragging = false,
}: {
  lead: KanbanLead;
  dragging?: boolean;
}) {
  return (
    <div
      className={`flex cursor-grab flex-col gap-1 rounded-md border bg-background p-3 text-sm shadow-sm ${
        dragging ? "rotate-2 cursor-grabbing shadow-lg" : ""
      }`}
    >
      <div className="font-medium">{lead.contactName ?? "Unnamed lead"}</div>
      {lead.contactOrg ? (
        <div className="text-xs text-muted-foreground">{lead.contactOrg}</div>
      ) : null}
      <div className="flex items-center justify-between pt-1">
        <span className="text-xs font-mono">{lead.value ? `${lead.value}` : "—"}</span>
        {lead.assignedToName ? (
          <span className="text-xs text-muted-foreground">{lead.assignedToName}</span>
        ) : null}
      </div>
    </div>
  );
}
