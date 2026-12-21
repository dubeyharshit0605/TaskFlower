import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from './api';

/** Load a list from the API and expose helpers for optimistic local updates. */
export function useList(path) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setItems(await api.get(path));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => { reload(); }, [reload]);

  const upsert = useCallback((item) => setItems((xs) => {
    const i = xs.findIndex((x) => x.id === item.id);
    if (i === -1) return [item, ...xs];
    const next = xs.slice();
    next[i] = item;
    return next;
  }), []);
  const remove = useCallback((id) => setItems((xs) => xs.filter((x) => x.id !== id)), []);

  return { items, setItems, loading, reload, upsert, remove };
}

/** Toggle a task's completion optimistically, rolling back on failure. */
export function useToggleTask({ upsert }) {
  return useCallback(async (task) => {
    upsert({ ...task, completed: !task.completed });
    try {
      upsert(await api.put(`/tasks/${task.id}`, { completed: !task.completed }));
    } catch (err) {
      upsert(task);
      toast.error(err.message);
    }
  }, [upsert]);
}
