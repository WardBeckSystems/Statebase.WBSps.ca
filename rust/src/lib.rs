// Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca).
//! STATEBASE: a module that only handles state (user, 2026-12-09: "the channel names and selected placement should be
//! only 1 copy on the state a base", "the want and get", "i would like a modules that just handles the state the pipe
//! growing thing... this is the statebase").
//!
//! One copy of everything the user names and picks in the XTM (the tapes, the positions' names, the placement on the
//! map …): every window and every machine on this TAP sees the same. A client WANTS (POST: these keys to these values)
//! and GETS (what is); the changes run down one growing pipe, each with its revision, so a client asks only for what
//! changed since the last it saw.
//!
//!   GET  /api/statebase            {rev, values: {key: value}}            everything
//!   GET  /api/statebase?since=n    {rev, values: {key: value | null}}     only what changed after rev n (null: gone)
//!   GET  /api/statebase?since=n&wait=ms                                  the same, held until something changes (≤ 30 s)
//!   POST /api/statebase            {key: value | null, …}  (the want)  → {rev}
//!
//! Kept in statebase.json beside the log (so a .WBS carries it: /api/settings).

mod plugin;
pub use plugin::plug;

use serde_json::{json, Map, Value};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

/// a key's value (Null: gone) and the revision that set it
struct Entry {
    value: Value,
    rev: u64,
}

pub struct Base {
    rev: u64,
    keys: std::collections::BTreeMap<String, Entry>,
}

impl Base {
    pub fn new(values: Map<String, Value>) -> Base {
        Base { rev: 1, keys: values.into_iter().map(|(k, v)| (k, Entry { value: v, rev: 1 })).collect() }
    }
    /// What is: everything (since 0), or what changed after `since` (a gone key as null).
    pub fn get(&self, since: u64) -> Value {
        let values: Map<String, Value> = self.keys.iter().filter(|(_, e)| e.rev > since && (since > 0 || !e.value.is_null())).map(|(k, e)| (k.clone(), e.value.clone())).collect();
        json!({"rev": self.rev, "values": values})
    }
    /// A want: each key set (null: gone); true when anything changed.
    pub fn want(&mut self, d: &Map<String, Value>) -> bool {
        let mut changed = false;
        for (k, v) in d {
            if k.is_empty() || k.len() > 200 {
                continue;
            }
            let same = self.keys.get(k).is_some_and(|e| e.value == *v) || (v.is_null() && !self.keys.contains_key(k));
            if same {
                continue;
            }
            if !changed {
                self.rev += 1;
                changed = true;
            }
            self.keys.insert(k.clone(), Entry { value: v.clone(), rev: self.rev });
        }
        changed
    }
    /// What is kept: the keys that are set.
    pub fn values(&self) -> Map<String, Value> {
        self.keys.iter().filter(|(_, e)| !e.value.is_null()).map(|(k, e)| (k.clone(), e.value.clone())).collect()
    }
    pub fn rev(&self) -> u64 {
        self.rev
    }
}

fn file() -> PathBuf {
    wbs_log::log_path().with_file_name("statebase.json")
}

fn base() -> &'static Mutex<Base> {
    static S: OnceLock<Mutex<Base>> = OnceLock::new();
    S.get_or_init(|| {
        let v = std::fs::read_to_string(file()).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v.as_object().cloned()).unwrap_or_default();
        Mutex::new(Base::new(v))
    })
}

pub fn get(since: u64) -> Value {
    base().lock().unwrap_or_else(|e| e.into_inner()).get(since)
}

/// Rung on every change: a long poll waits on it.
fn bell() -> &'static std::sync::Condvar {
    static C: OnceLock<std::sync::Condvar> = OnceLock::new();
    C.get_or_init(std::sync::Condvar::new)
}

/// A long poll (user, 2026-12-09: "why so many calls"): what changed after `since`, answered as soon as something
/// does, or after `wait_ms` with nothing (so a window asks once, not twice a second).
pub fn get_wait(since: u64, wait_ms: u64) -> Value {
    let mut b = base().lock().unwrap_or_else(|e| e.into_inner());
    let until = std::time::Instant::now() + std::time::Duration::from_millis(wait_ms.min(30_000));
    while since > 0 && b.rev() <= since {
        let left = until.saturating_duration_since(std::time::Instant::now());
        if left.is_zero() { break; }
        b = bell().wait_timeout(b, left).unwrap_or_else(|e| e.into_inner()).0;
    }
    b.get(since)
}

/// The store as a device (GET /api/plugins): one statebase, its revision and how many keys it holds.
pub fn devices() -> Vec<wbs_plugin::Device> {
    vec![device(&base().lock().unwrap_or_else(|e| e.into_inner()))]
}

fn device(b: &Base) -> wbs_plugin::Device {
    wbs_plugin::Device {
        id: "store".into(),
        label: "STATEBASE".into(),
        kind: "state-store".into(),
        on: true,
        writes: Vec::new(),
        reads: Vec::new(),
        endpoints: vec!["/api/statebase#store".into()],
        extra: json!({"rev": b.rev(), "keys": b.keys.values().filter(|e| !e.value.is_null()).count(), "file": "statebase.json"}),
    }
}

pub fn want(d: &Map<String, Value>) -> Value {
    let mut b = base().lock().unwrap_or_else(|e| e.into_inner());
    if b.want(d) {
        bell().notify_all();
        if let Err(e) = std::fs::write(file(), serde_json::to_string_pretty(&b.values()).unwrap_or_default()) {
            wbs_log::warn("statebase", &format!("could not save {}: {e}", file().display()));
        }
    }
    json!({"rev": b.rev()})
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn devices_the_store() {
        let mut b = Base::new(Map::new());
        b.want(serde_json::from_str::<Value>(r#"{"a": 1, "b": null}"#).unwrap().as_object().unwrap());
        let d = device(&b);
        assert_eq!((d.id.as_str(), d.kind.as_str(), d.extra["keys"].as_u64(), d.extra["rev"].as_u64()), ("store", "state-store", Some(1), Some(2)));
        assert_eq!(d.endpoints, ["/api/statebase#store"]);
    }

    #[test]
    fn wants_and_gets_down_the_pipe() {
        let mut b = Base::new(Map::new());
        let w = |s: &str| serde_json::from_str::<Value>(s).unwrap().as_object().unwrap().clone();
        assert!(b.want(&w(r#"{"xtm.placement.v1": "badminton", "xtm.faders.tapes": {"1": "FAR"}}"#)));
        let r1 = b.rev();
        assert_eq!(b.get(0)["values"]["xtm.placement.v1"], "badminton");
        assert!(!b.want(&w(r#"{"xtm.placement.v1": "badminton"}"#)), "the same again: no change");
        assert!(b.want(&w(r#"{"xtm.placement.v1": "tennis", "xtm.faders.tapes": null}"#)));
        let since = b.get(r1);
        assert_eq!(since["values"]["xtm.placement.v1"], "tennis");
        assert!(since["values"]["xtm.faders.tapes"].is_null(), "a gone key comes down the pipe as null");
        assert!(b.get(0)["values"].get("xtm.faders.tapes").is_none(), "and is not in what is");
        assert_eq!(b.get(b.rev())["values"].as_object().unwrap().len(), 0, "nothing after the last");
        assert!(!b.values().contains_key("xtm.faders.tapes"));
    }
}
