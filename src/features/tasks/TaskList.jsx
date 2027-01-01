import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../../components/ui/Icon';
import { useUserData } from '../../providers/UserDataProvider.jsx';
import { useAskDialog } from '../../components/ui/useAskDialog';
import { moveItem } from '../../lib/moveItem.js';
import { archiveTaskById } from '../../lib/tasks.js';
import ArchiveDialog from './ArchiveDialog.jsx';
import './TaskList.css';

const formatDueDate = (value) => {
    const [year, month, day] = String(value).split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};

const TaskList = () => {
    const { loading, tasks, setTasks, archivedTasks, setArchivedTasks, activeTask, settings, setSettings } = useUserData();
    const actionRef = useRef(null);
    const [expandedId, setExpandedId] = useState(null);
    useEffect(() => {
        actionRef.current?.closest('.task-item')?.scrollIntoView?.({ block: 'nearest' });
    }, [expandedId]);

    const [newTask, setNewTask] = useState('');
    const [newTaskDueDate, setNewTaskDueDate] = useState('');
    const [showArchive, setShowArchive] = useState(false);
    const [animatingTaskId, setAnimatingTaskId] = useState(null);
    const [editingTaskId, setEditingTaskId] = useState(null);
    const [editingText, setEditingText] = useState('');
    const [addingSubtaskId, setAddingSubtaskId] = useState(null);
    const [subtaskDraft, setSubtaskDraft] = useState('');
    const [confirmRemoveId, setConfirmRemoveId] = useState(null);
    const [editingSubtaskId, setEditingSubtaskId] = useState(null);
    const [subtaskEditText, setSubtaskEditText] = useState('');
    const [reorderNotice, setReorderNotice] = useState('');
    const { ask, askDialog } = useAskDialog();
    const dragTaskIdRef = useRef(null);
    const latestTasksRef = useRef({ tasks, archivedTasks });
    const completionTimersRef = useRef(new Map());
    useEffect(() => { latestTasksRef.current = { tasks, archivedTasks }; }, [tasks, archivedTasks]);
    useEffect(() => {
        const timers = completionTimersRef.current;
        return () => { for (const timeout of timers.values()) clearTimeout(timeout); timers.clear(); };
    }, []);

    const closeArchive = useCallback(() => setShowArchive(false), []);

    const toggleArchive = () => setShowArchive(prev => !prev);

    const addTask = (e) => {
        e.preventDefault();
        if (!newTask.trim()) return;
        const id = crypto.randomUUID();
        setTasks(prev => [...(Array.isArray(prev) ? prev : []), { id, text: newTask.trim(), completed: false, estimatedPomodoros: 1, completedPomodoros: 0, dueDate: newTaskDueDate || null, subtasks: [], createdAt: new Date().toISOString() }]);
        if (!activeTask) setSettings(prev => ({ ...prev, activeTaskId: id }));
        setNewTask('');
        setNewTaskDueDate('');
    };

    const toggleTask = (id) => {
        const task = tasks.find(t => t.id === id);
        if (task && !task.completed) {
            if (completionTimersRef.current.has(id)) return;
            setAnimatingTaskId(id);
            const timeout = setTimeout(() => {
                completionTimersRef.current.delete(id);
                archiveTask(id);
                setAnimatingTaskId(null);
            }, 400);
            completionTimersRef.current.set(id, timeout);
            return;
        }

        setTasks(prev => prev.map(t =>
            t.id === id ? { ...t, completed: !t.completed } : t
        ));
    };

    const archiveTask = (id) => {
        const latest = latestTasksRef.current;
        const result = archiveTaskById(latest.tasks, latest.archivedTasks, id);
        latestTasksRef.current = result;
        setTasks(result.tasks);
        setArchivedTasks(result.archivedTasks);
    };


    const startEditing = (task) => {
        setEditingTaskId(task.id);
        setEditingText(task.text);
    };

    const saveEditing = (event) => {
        event.preventDefault();
        const trimmed = editingText.trim();
        if (trimmed) {
            setTasks(prev => prev.map(task => task.id === editingTaskId ? { ...task, text: trimmed } : task));
        }
        setEditingTaskId(null);
        setEditingText('');
    };

    const removeActiveTask = (id) => {
        setTasks(prev => prev.filter(task => task.id !== id));
        setConfirmRemoveId(null);
    };

    const addSubtask = (taskId, text) => {
        const value = text.trim();
        if (!value) return;
        setTasks(prev => prev.map(task => task.id === taskId ? {
            ...task,
            subtasks: [...(task.subtasks || []), { id: crypto.randomUUID(), text: value, completed: false }],
        } : task));
    };

    const submitSubtask = (taskId) => {
        addSubtask(taskId, subtaskDraft);
        setSubtaskDraft('');
        setAddingSubtaskId(null);
    };

    const cancelSubtask = () => {
        setSubtaskDraft('');
        setAddingSubtaskId(null);
    };

    const toggleSubtask = (taskId, subtaskId) => {
        setTasks(prev => prev.map(task => task.id === taskId ? {
            ...task,
            subtasks: (task.subtasks || []).map(subtask => subtask.id === subtaskId ? { ...subtask, completed: !subtask.completed } : subtask),
        } : task));
    };

    const saveSubtaskName = (taskId) => {
        const value = subtaskEditText.trim();
        if (value) {
            setTasks(prev => prev.map(task => task.id === taskId ? {
                ...task,
                subtasks: (task.subtasks || []).map(subtask => subtask.id === editingSubtaskId ? { ...subtask, text: value } : subtask),
            } : task));
        }
        setEditingSubtaskId(null);
    };

    // Capture only explicit moves. Editing a task or typing must not trigger layout reads.
    const listRef = useRef(null);
    const positions = useRef(null);
    const captureRows = () => {
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        positions.current = new Map(Array.from(listRef.current.children, row => [row, row.offsetTop]));
    };
    useLayoutEffect(() => {
        if (!positions.current) return;
        for (const [row, top] of positions.current) {
            const delta = top - row.offsetTop;
            if (delta && row.isConnected) row.animate?.(
                [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }],
                { duration: 280, easing: 'cubic-bezier(.2,.85,.25,1)' }
            );
        }
        positions.current = null;
    }, [tasks]);

    const reorderTask = (targetId) => {
        const sourceId = dragTaskIdRef.current;
        if (!sourceId || sourceId === targetId) return;
        captureRows();
        setTasks(prev => {
            const sourceIndex = prev.findIndex(task => task.id === sourceId);
            const targetIndex = prev.findIndex(task => task.id === targetId);
            if (sourceIndex < 0 || targetIndex < 0) return prev;
            const next = [...prev];
            const [moved] = next.splice(sourceIndex, 1);
            next.splice(targetIndex, 0, moved);
            return next;
        });
        dragTaskIdRef.current = null;
    };

    const moveTask = (task, offset) => {
        captureRows();
        setTasks(prev => moveItem(prev, task.id, offset));
        const position = tasks.findIndex(item => item.id === task.id) + offset + 1;
        setReorderNotice(`${task.text} moved to position ${position} of ${tasks.length}`);
    };

    const changeEstimate = (id, change) => setTasks(prev => prev.map(item => item.id === id
        ? { ...item, estimatedPomodoros: Math.min(12, Math.max(1, (item.estimatedPomodoros || 1) + change)) }
        : item));

    const saveRoutine = async () => {
        if (tasks.length === 0) return;
        const name = await ask({ title: 'Save these tasks as a routine', input: { label: 'Routine name', maxLength: 24 }, confirmLabel: 'Save' });
        if (!name) return;
        const routine = { id: crypto.randomUUID(), name, tasks: tasks.map(task => ({ text: task.text, estimatedPomodoros: task.estimatedPomodoros || 1, subtasks: task.subtasks || [] })) };
        setSettings(prev => ({ ...prev, routines: [...(Array.isArray(prev.routines) ? prev.routines : []), routine].slice(-8) }));
    };

    const deleteRoutine = async (routine) => {
        if (!await ask({ title: `Delete the routine “${routine.name}”?`, confirmLabel: 'Delete', danger: true })) return;
        setSettings(prev => ({ ...prev, routines: (Array.isArray(prev.routines) ? prev.routines : []).filter(item => item.id !== routine.id) }));
    };

    const applyRoutine = async (routine) => {
        if (tasks.length > 0 && !await ask({ title: `Replace current tasks with “${routine.name}”?`, confirmLabel: 'Replace', danger: true })) return;
        setTasks((routine.tasks || []).map(task => ({ ...task, id: crypto.randomUUID(), completed: false, completedPomodoros: 0, dueDate: null, subtasks: (task.subtasks || []).map(subtask => ({ ...subtask, id: crypto.randomUUID(), completed: false }),), createdAt: new Date().toISOString() })));
        setSettings(prev => ({ ...prev, activeTaskId: null }));
    };


    return (
        <div id="focus-tasks" className="task-list-container glass-panel">
            <div className="task-header">
                <h2>Tasks <small>{tasks.length}</small></h2>
                {tasks.length > 0 && <button className="save-routine" onClick={saveRoutine}>Save routine</button>}
                {archivedTasks.length > 0 && (
                    <button
                        className="archive-btn"
                        onClick={toggleArchive}
                        title="View archived tasks"
                        aria-label="View archived tasks"
                        aria-pressed={showArchive}
                    >
                        Archive <span>{archivedTasks.length}</span>
                    </button>
                )}
            </div>
            <form onSubmit={addTask} className="task-form">
                <input
                    type="text"
                    value={newTask}
                    onChange={(e) => setNewTask(e.target.value)}
                    placeholder="Add a task…"
                    aria-label="New task"
                    className="task-input"
                />
                <label className={newTaskDueDate ? 'due-picker has-date' : 'due-picker'} title="Task due date">
                    <Icon name="calendar" size={18} />
                    <input type="date" value={newTaskDueDate} onChange={(event) => setNewTaskDueDate(event.target.value)} className="task-date" aria-label="Task due date" />
                </label>
                <button type="submit" className="add-btn" aria-label="Add task">
                    <Icon name="plus" />
                </button>
            </form>
            <div className="routine-bar">
                {(Array.isArray(settings.routines) ? settings.routines : []).map(routine => <span key={routine.id} className="routine-chip"><button onClick={() => applyRoutine(routine)}>{routine.name}</button><button onClick={() => deleteRoutine(routine)} aria-label={`Delete routine ${routine.name}`}><Icon name="close" size={14} /></button></span>)}
            </div>
            <ul ref={listRef} className="task-list">
                {(!Array.isArray(tasks) || tasks.length === 0) && (
                    <li className="task-empty">
                        <strong>What’s your focus?</strong>
                        <span>Add one priority for this session.</span>
                    </li>
                )}
                {(Array.isArray(tasks) ? tasks : []).map((task, index) => (
                    <li
                        key={task.id}
                        draggable
                        onDragStart={() => { dragTaskIdRef.current = task.id; }}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={() => reorderTask(task.id)}
                        className={`task-item ${task.completed ? 'completed' : ''} ${activeTask?.id === task.id ? 'active-task' : ''} ${animatingTaskId === task.id ? 'animating' : ''} ${editingTaskId === task.id ? 'is-editing' : ''} ${confirmRemoveId === task.id ? 'is-confirming' : ''} ${addingSubtaskId === task.id ? 'is-adding-subtask' : ''}`}
                    >
                        <button className="checkbox-wrapper" onClick={() => toggleTask(task.id)} aria-label={`Complete ${task.text}`}>
                            {task.completed && <Icon name="check" size={14} />}
                        </button>
                        {editingTaskId === task.id ? (
                            <form className="task-edit-form" onSubmit={saveEditing}>
                                <input autoFocus onKeyDown={event => { if (event.key === 'Escape') setEditingTaskId(null); }} value={editingText} onChange={(event) => setEditingText(event.target.value)} aria-label="Edit task" />
                                <button type="submit">Save</button>
                            </form>
                        ) : (
                            <button className="task-content" onClick={() => setSettings({ ...settings, activeTaskId: task.id })}
                              title="Focus on this task" aria-label={`Focus ${task.text}`} aria-pressed={activeTask?.id === task.id}><span className="task-text">{task.text}</span>{task.dueDate && <small>Due {formatDueDate(task.dueDate)}</small>}</button>
                        )}
                        <div className="pomodoro-estimate" title="Focus sessions done / estimated" aria-label={`${task.completedPomodoros || 0} of ${task.estimatedPomodoros || 1} focus sessions`}>{task.completedPomodoros || 0}/{task.estimatedPomodoros || 1}</div>

                        {editingTaskId !== task.id && (
                          <button className="task-more" aria-label={`Options for ${task.text}`}
                            aria-expanded={expandedId === task.id} onClick={() => {
                              setConfirmRemoveId(null);
                              setExpandedId(expandedId === task.id ? null : task.id);
                            }}>•••</button>
                        )}
                        {expandedId === task.id && (
                          <div ref={actionRef} className="task-item-actions" onKeyDown={event => {
                            if (event.key === 'Escape') {
                              event.currentTarget.closest('.task-item').querySelector('.task-more').focus();
                              setExpandedId(null);
                              setConfirmRemoveId(null);
                            }
                          }}>
                            <div className="task-action-group task-action-group-primary">
                                <span>Sessions</span>
                                <button onClick={() => changeEstimate(task.id, -1)} disabled={(task.estimatedPomodoros || 1) <= 1} aria-label={`Decrease estimate for ${task.text}`} title="Remove one session from the estimate">−</button>
                                <strong>{task.estimatedPomodoros || 1}</strong>
                                <button onClick={() => changeEstimate(task.id, 1)} disabled={task.estimatedPomodoros >= 12} aria-label={`Increase estimate for ${task.text}`} title="Add one session to the estimate">+</button>
                                <button onClick={() => { if (addingSubtaskId === task.id) { cancelSubtask(); } else { setAddingSubtaskId(task.id); setSubtaskDraft(''); } }} aria-label={`Add subtask to ${task.text}`} aria-expanded={addingSubtaskId === task.id} aria-pressed={addingSubtaskId === task.id}>{addingSubtaskId === task.id ? 'Close' : '+ Subtask'}</button>
                            </div>
                            <div className="task-action-group task-action-group-secondary">
                                <button onClick={() => moveTask(task, -1)} disabled={index === 0} aria-label={`Move ${task.text} up`} title="Move up"><Icon name="chevron-up" size={16} /></button>
                                <button onClick={() => moveTask(task, 1)} disabled={index === tasks.length - 1} aria-label={`Move ${task.text} down`} title="Move down"><Icon name="chevron-down" size={16} /></button>
                                <button onClick={() => startEditing(task)} aria-label={`Edit ${task.text}`}>Edit</button>
                                <div className="remove-trigger">
                                  {confirmRemoveId === task.id ? (
                                    <div className="remove-confirm">
                                      <span>Remove?</span>
                                      <button type="button" onClick={() => setConfirmRemoveId(null)}>No</button>
                                      <button type="button" className="danger" onClick={() => removeActiveTask(task.id)}>Yes</button>
                                    </div>
                                  ) : (
                                    <button className="danger" onClick={() => setConfirmRemoveId(task.id)} aria-label={`Remove ${task.text}`}>Remove</button>
                                  )}
                                </div>
                            </div>
                          </div>
                        )}

                        {addingSubtaskId === task.id && (
                          <form className="subtask-composer" onSubmit={(e) => { e.preventDefault(); submitSubtask(task.id); }}>
                            <span className="subtask-ghost" aria-hidden="true" />
                            <input autoFocus value={subtaskDraft} onChange={(e) => setSubtaskDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); cancelSubtask(); } }} placeholder="What's the subtask?" aria-label={`New subtask for ${task.text}`} />
                            <span className="subtask-hint" aria-hidden="true">{subtaskDraft.trim() ? 'Enter to add' : 'Esc to close'}</span>
                          </form>
                        )}
                        {(task.subtasks || []).length > 0 && <ul className="subtask-list">{(task.subtasks || []).map(subtask => (
                          <li key={subtask.id}>
                            <input type="checkbox" checked={subtask.completed} onChange={() => toggleSubtask(task.id, subtask.id)} aria-label={`Complete subtask ${subtask.text}`} />
                            {editingSubtaskId === subtask.id ? (
                              <input className="subtask-rename" autoFocus value={subtaskEditText} onChange={(e) => setSubtaskEditText(e.target.value)} onFocus={(e) => e.target.select()} onBlur={() => saveSubtaskName(task.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveSubtaskName(task.id); } else if (e.key === 'Escape') { e.preventDefault(); setEditingSubtaskId(null); } }} aria-label="Rename subtask" />
                            ) : (
                              <button type="button" className={`subtask-name ${subtask.completed ? 'done' : ''}`} onClick={() => { setEditingSubtaskId(subtask.id); setSubtaskEditText(subtask.text); }} title="Click to rename">{subtask.text}</button>
                            )}
                          </li>
                        ))}</ul>}
                    </li>
                ))}
            </ul>

            <p className="sr-only" role="status">{reorderNotice}</p>
            {askDialog}
            {showArchive && <ArchiveDialog onClose={closeArchive} />}
            {loading && (
                <div className="task-sync-status" aria-live="polite">Syncing…</div>
            )}
        </div>
    );
};

export default TaskList;
