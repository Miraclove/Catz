use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::PathBuf;

use serde::Deserialize;

pub(crate) fn directory() -> Option<PathBuf> {
    let user_dir = dirs::home_dir()?;
    Some(user_dir.join(
        std::env::var_os("CODEX_HOME")
            .filter(|directory| !directory.is_empty())
            .unwrap_or_else(|| ".codex".into()),
    ))
}

pub(crate) fn valid_id(id: &str) -> bool {
    (8..=80).contains(&id.len())
        && id.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

pub(crate) fn title(id: &str) -> Option<String> {
    let index = File::open(directory()?.join("session_index.jsonl")).ok()?;
    latest_title(BufReader::new(index), id)
}

fn latest_title(index: impl BufRead, id: &str) -> Option<String> {
    #[derive(Deserialize)]
    struct Entry {
        id: String,
        thread_name: String,
    }

    let name = index
        .lines()
        .map_while(Result::ok)
        .filter(|line| line.contains(id))
        .filter_map(|line| serde_json::from_str::<Entry>(&line).ok())
        .filter(|entry| entry.id == id)
        .last()?
        .thread_name;
    let name = name.trim();
    (!name.is_empty()).then(|| name.chars().take(240).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uses_the_latest_title_for_only_the_matching_session() {
        let index = br#"{"id":"thread_one","thread_name":"Old title"}
{"id":"thread_two","thread_name":"Another title"}
{"id":"thread_one","thread_name":"Renamed task"}
{"id":"thread_one",
{"id":"thread_one_extra","thread_name":"Prefix match only"}"#;
        assert_eq!(latest_title(index.as_slice(), "thread_one").as_deref(), Some("Renamed task"));
        assert_eq!(latest_title(index.as_slice(), "thread_missing"), None);
    }
}
