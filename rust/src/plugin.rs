// Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca).
//! STATEBASE plugs in /api/statebase: GET what is (?since=rev: the pipe after it), POST a want.

use wbs_plugin::reply::{loads_obj, qs_int};
use wbs_plugin::{json_reply, Plugin, RouteResult};

struct Statebase;

impl Plugin for Statebase {
    wbs_plugin::endpoints!();
    fn name(&self) -> &'static str {
        "statebase"
    }
    fn devices(&self) -> Vec<wbs_plugin::Device> {
        crate::devices()
    }
    fn get(&self, path: &str, query: &str) -> Option<RouteResult> {
        (path == "/api/statebase").then(|| {
            let since = qs_int(query, "since", 0)?.max(0) as u64;
            let wait = qs_int(query, "wait", 0)?.max(0) as u64;
            Ok(json_reply(&if wait > 0 { crate::get_wait(since, wait) } else { crate::get(since) }))
        })
    }
    fn post(&self, path: &str, body: &str) -> Option<RouteResult> {
        (path == "/api/statebase").then(|| loads_obj(body).map(|d| json_reply(&crate::want(&d))))
    }
}

/// Plug the statebase into the host.
pub fn plug() {
    wbs_plugin::register(&Statebase);
}
