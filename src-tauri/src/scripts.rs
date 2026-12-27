//! Read-only browsing of ScriptBlox and Rscripts. Script text is only ever
//! returned as text: Relapse has no way to run it.
use reqwest::{Client, Response};
use serde_json::Value;
use std::time::Duration;
use tauri::State;

const MAX_LIST: usize = 4 * 1024 * 1024;
const MAX_SCRIPT: usize = 4 * 1024 * 1024;
const FILTERS: [&str; 4] = ["verified", "keyless", "universal", "unpatched"];

type Request = (&'static str, Vec<(&'static str, String)>);

/// Build a list request from known values only, so the page cannot choose the host.
fn list_request(
    source: &str,
    query: &str,
    page: u32,
    sort: &str,
    filters: &[String],
) -> Result<Request, String> {
    let q = query.trim();
    let page = page.clamp(1, 10_000).to_string();
    match source {
        "scriptblox" => {
            let sort = match sort {
                "newest" => "createdAt",
                "views" => "views",
                "likes" => "likeCount",
                _ => return Err("Unknown sort order.".into()),
            };
            let mut params = vec![
                ("page", page),
                ("max", "20".to_owned()),
                ("sortBy", sort.to_owned()),
                ("order", "desc".to_owned()),
            ];
            for filter in FILTERS {
                if filters.iter().any(|f| f == filter) {
                    params.push(match filter {
                        "verified" => ("verified", "1".to_owned()),
                        "keyless" => ("key", "0".to_owned()),
                        "universal" => ("universal", "1".to_owned()),
                        _ => ("patched", "0".to_owned()),
                    });
                }
            }
            if q.is_empty() {
                Ok(("https://scriptblox.com/api/script/fetch", params))
            } else {
                params.push(("q", q.to_owned()));
                Ok(("https://scriptblox.com/api/script/search", params))
            }
        }
        "rscripts" => {
            let sort = match sort {
                "newest" => "date",
                "views" => "views",
                "likes" => "likes",
                _ => return Err("Unknown sort order.".into()),
            };
            let mut params = vec![
                ("page", page),
                ("orderBy", sort.to_owned()),
                ("sort", "desc".to_owned()),
            ];
            if !q.is_empty() {
                params.push(("q", q.to_owned()));
            }
            Ok(("https://rscripts.net/api/v2/scripts", params))
        }
        _ => Err("Unknown script source.".into()),
    }
}

/// ScriptBlox is addressed by ID; Rscripts gives each script its own raw file.
fn text_url(source: &str, reference: &str) -> Result<String, String> {
    match source {
        "scriptblox"
            if reference.len() == 24 && reference.bytes().all(|b| b.is_ascii_hexdigit()) =>
        {
            Ok(format!("https://scriptblox.com/api/script/raw/{reference}"))
        }
        "rscripts" => {
            let name = reference
                .strip_prefix("https://rscripts.net/raw/")
                .unwrap_or("");
            let safe = !name.is_empty()
                && !name.contains("..")
                && name.bytes().all(|b| {
                    b.is_ascii_graphic() && !matches!(b, b'/' | b'\\' | b'?' | b'#' | b'@')
                });
            if safe {
                Ok(reference.to_owned())
            } else {
                Err("This script has no readable source.".into())
            }
        }
        _ => Err("This script has no readable source.".into()),
    }
}

fn site(source: &str) -> &'static str {
    if source == "rscripts" {
        "Rscripts"
    } else {
        "ScriptBlox"
    }
}

async fn body(mut response: Response, name: &str, limit: usize) -> Result<Vec<u8>, String> {
    if !response.status().is_success() {
        return Err(match response.status().as_u16() {
            404 => format!("{name} no longer has that script."),
            429 => format!("{name} is busy. Wait a moment, then try again."),
            code => format!("{name} returned {code}."),
        });
    }
    let mut out = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| format!("{name} stopped responding."))?
    {
        if out.len() + chunk.len() > limit {
            return Err(format!("That {name} response is too large."));
        }
        out.extend_from_slice(&chunk);
    }
    Ok(out)
}

async fn fetch_list(
    http: &Client,
    source: &str,
    query: &str,
    page: u32,
    sort: &str,
    filters: &[String],
) -> Result<Value, String> {
    let (url, params) = list_request(source, query, page, sort, filters)?;
    let name = site(source);
    let response = http
        .get(url)
        .query(&params)
        .timeout(Duration::from_secs(20))
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|_| format!("{name} is unreachable."))?;
    serde_json::from_slice(&body(response, name, MAX_LIST).await?)
        .map_err(|_| format!("{name} sent an unexpected response."))
}

async fn fetch_text(http: &Client, source: &str, reference: &str) -> Result<String, String> {
    let url = text_url(source, reference)?;
    let name = site(source);
    let response = http
        .get(url)
        .timeout(Duration::from_secs(20))
        .send()
        .await
        .map_err(|_| format!("{name} is unreachable."))?;
    String::from_utf8(body(response, name, MAX_SCRIPT).await?)
        .map_err(|_| "That script is not readable text.".into())
}

#[tauri::command]
pub async fn script_list(
    http: State<'_, Client>,
    source: String,
    query: String,
    page: u32,
    sort: String,
    filters: Vec<String>,
) -> Result<Value, String> {
    fetch_list(&http, &source, &query, page, &sort, &filters).await
}

#[tauri::command]
pub async fn script_text(
    http: State<'_, Client>,
    source: String,
    reference: String,
) -> Result<String, String> {
    fetch_text(&http, &source, &reference).await
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Needs the internet: cargo test live -- --ignored
    #[test]
    #[ignore]
    fn live_sites_answer() {
        tauri::async_runtime::block_on(async {
            let http = crate::roblox::http().unwrap();
            for (source, list, id) in [
                ("scriptblox", "/result/scripts", "_id"),
                ("rscripts", "/scripts", "rawScript"),
            ] {
                for query in ["", "camera"] {
                    let json = fetch_list(&http, source, query, 1, "views", &[])
                        .await
                        .unwrap();
                    let rows = json.pointer(list).unwrap().as_array().unwrap();
                    assert!(!rows.is_empty(), "{source} {query}");
                    // Old listings can point to files the site has removed.
                    let mut opened = false;
                    for row in rows.iter().take(5) {
                        let reference = row[id].as_str().unwrap();
                        match fetch_text(&http, source, reference).await {
                            Ok(text) => {
                                assert!(!text.trim().is_empty(), "{source} {query}");
                                opened = true;
                                break;
                            }
                            Err(e) => assert!(e.contains("no longer"), "{source} {query}: {e}"),
                        }
                    }
                    assert!(opened, "{source} {query}");
                }
            }
        });
    }

    #[test]
    fn builds_known_requests_only() {
        let (url, params) = list_request(
            "scriptblox",
            " camera ",
            0,
            "views",
            &["keyless".into(), "bogus".into()],
        )
        .unwrap();
        assert_eq!(url, "https://scriptblox.com/api/script/search");
        assert!(params.contains(&("page", "1".into())));
        assert!(params.contains(&("q", "camera".into())));
        assert!(params.contains(&("key", "0".into())));
        assert_eq!(params.len(), 6);
        let (url, params) = list_request("rscripts", "", 2, "newest", &[]).unwrap();
        assert_eq!(url, "https://rscripts.net/api/v2/scripts");
        assert!(params.contains(&("orderBy", "date".into())));
        assert!(list_request("elsewhere", "", 1, "views", &[]).is_err());
        assert!(list_request("rscripts", "", 1, "random", &[]).is_err());
    }

    #[test]
    fn script_text_stays_on_each_site() {
        assert!(text_url("scriptblox", "68aeb28dd1f45cb1142fbda1").is_ok());
        assert!(text_url("scriptblox", "../fetch").is_err());
        assert!(text_url("rscripts", "https://rscripts.net/raw/a-b_1.txt").is_ok());
        for bad in [
            "https://example.com/raw/a.txt",
            "https://rscripts.net/raw/",
            "https://rscripts.net/raw/../api",
            "https://rscripts.net/raw/a?b=c",
        ] {
            assert!(text_url("rscripts", bad).is_err(), "{bad}");
        }
    }
}
