//! Native menu bar built from the shared command registry
//! (`src/features/palette/commandIds.json`). Every custom item id equals a
//! command id; activating one emits `menu:<id>` to the frontend.

use serde::Deserialize;

use crate::i18n::tr;
use std::collections::HashSet;
use tauri::menu::{
    CheckMenuItem, IsMenuItem, Menu, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu,
};
use tauri::{App, AppHandle, Emitter, Wry};

use crate::settings_window;

const COMMANDS_JSON: &str = include_str!("../../src/features/palette/commandIds.json");

const APP_MENU_GROUP: &str = "margin";
/// Custom Quit item: the frontend saves pending edits, then calls `quit_app`.
pub const QUIT_ID: &str = "quit";
const EDIT_GROUP: &str = "edit";
const HELP_GROUP: &str = "help";
const EVENT_PREFIX: &str = "menu:";

/// Items rendered as `CheckMenuItem` so the frontend can reflect their state.
const CHECK_IDS: &[&str] = &[
    "toggleSidebar",
    "toggleLibrary",
    "toggleOutline",
    "toggleStatistics",
    "togglePreview",
    "splitPreview",
    "toggleDistractionFree",
    "toggleDark",
    "toggleSpelling",
    "toggleGrammar",
    "toggleSmartQuotes",
    "toggleFavorite",
    // Focus menu: four switches, each with its options.
    "focusToggle",
    "focusSentence",
    "focusParagraph",
    "toggleTypewriter",
    "toggleSyntax",
    "syntaxAdj",
    "syntaxNoun",
    "syntaxAdv",
    "syntaxVerb",
    "syntaxConj",
    "toggleStyleCheck",
    "styleFillers",
    "styleCliches",
    "styleRedundancies",
    "styleCustom",
    "toggleAuthors",
    "hideHuman",
    "hideAi",
    "hideReference",
];

/// A separator follows each of these ids inside its group.
const SEPARATOR_AFTER: &[&str] = &[
    "about",
    "settings",
    "lockNow",
    "restoreSamples",
    "openQuickly",
    "setWordGoal",
    "moveTo",
    "revealInFinder",
    "exportPdf",
    "restoreArchive",
    "heading3",
    "link",
    "quote",
    "toggleStatistics",
    "splitPreview",
    "unfoldAll",
    "commandPalette",
    "toggleSmartQuotes",
    "toggleTypewriter",
    "syntaxConj",
    "styleCustom",
    "forward",
    "previousTab",
];

/// Options shown one level in, under the switch they belong to (Focus menu).
const INDENTED_IDS: &[&str] = &[
    "focusSentence",
    "focusParagraph",
    "syntaxAdj",
    "syntaxNoun",
    "syntaxAdv",
    "syntaxVerb",
    "syntaxConj",
    "styleFillers",
    "styleCliches",
    "styleRedundancies",
    "styleCustom",
    "hideHuman",
    "hideAi",
    "hideReference",
];
const FOCUS_GROUP: &str = "focus";

type Item = MenuItemKind<Wry>;

#[derive(Deserialize)]
struct Registry {
    groups: Vec<Group>,
    commands: Vec<Command>,
}

#[derive(Deserialize)]
struct Group {
    id: String,
    label: String,
}

#[derive(Deserialize, Clone)]
struct Command {
    id: String,
    group: String,
    label: String,
    #[serde(default)]
    accelerator: Option<String>,
}

fn registry() -> Registry {
    serde_json::from_str(COMMANDS_JSON).expect("commandIds.json is valid")
}

/// All command ids from the shared registry, in JSON order.
pub fn menu_ids() -> Vec<String> {
    registry().commands.into_iter().map(|c| c.id).collect()
}

/// Builds the full menu bar: one submenu per JSON group plus a native Window menu.
pub fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let reg = registry();
    let menu = Menu::new(app)?;
    for group in &reg.groups {
        if group.id == HELP_GROUP {
            menu.append(&window_menu(app)?)?;
        }
        let submenu = build_group(app, group, &reg.commands)?;
        if group.id == HELP_GROUP {
            mark_help_menu(&submenu);
        }
        menu.append(&submenu)?;
    }
    Ok(menu)
}

/// Sets the menu on the app and forwards custom item activations as `menu:<id>` events.
pub fn attach(app: &App) -> tauri::Result<()> {
    app.set_menu(build_menu(app.handle())?)?;
    #[cfg(target_os = "macos")]
    indent_focus_options();
    let known: HashSet<String> = menu_ids().into_iter().chain([QUIT_ID.to_string()]).collect();
    app.on_menu_event(move |handle, event| {
        let id = event.id().as_ref();
        if !known.contains(id) {
            return;
        }
        match route(id, settings_window::is_focused(handle)) {
            Route::CloseSettings => settings_window::close(handle),
            Route::ToMain { raise } => {
                if raise {
                    settings_window::raise_main(handle);
                }
                if let Err(err) = handle.emit(&format!("{EVENT_PREFIX}{id}"), id) {
                    log::warn!("failed to emit menu event '{id}': {err}");
                }
            }
        }
    });
    Ok(())
}

/// Where a menu command goes. Commands always run in the main window, but
/// while Settings is the key window nothing may happen out of sight: ⌘W
/// (Close Tab) closes Settings, as it does in any non-document window, and
/// every other command first brings the main window forward. Quit and Settings
/// itself need no raise.
#[derive(Debug, PartialEq, Eq)]
enum Route {
    CloseSettings,
    ToMain { raise: bool },
}

const CLOSE_TAB_ID: &str = "closeTab";
const SETTINGS_ID: &str = "settings";

fn route(id: &str, is_settings_focused: bool) -> Route {
    if !is_settings_focused {
        return Route::ToMain { raise: false };
    }
    match id {
        CLOSE_TAB_ID => Route::CloseSettings,
        QUIT_ID | SETTINGS_ID => Route::ToMain { raise: false },
        _ => Route::ToMain { raise: true },
    }
}

#[tauri::command]
pub fn set_menu_checked(app: AppHandle, id: String, checked: bool) -> Result<(), String> {
    match find_item(&app, &id)? {
        MenuItemKind::Check(item) => item.set_checked(checked).map_err(|e| e.to_string()),
        _ => Err(format!("menu item '{id}' is not a check item")),
    }
}

#[tauri::command]
pub fn set_menu_label(app: AppHandle, id: String, label: String) -> Result<(), String> {
    match find_item(&app, &id)? {
        MenuItemKind::MenuItem(item) => item.set_text(&label).map_err(|e| e.to_string()),
        MenuItemKind::Check(item) => item.set_text(&label).map_err(|e| e.to_string()),
        _ => Err(format!("menu item '{id}' cannot be relabelled")),
    }
}

fn find_item(app: &AppHandle, id: &str) -> Result<Item, String> {
    let menu = app.menu().ok_or("no application menu is set")?;
    menu.items()
        .map_err(|e| e.to_string())?
        .iter()
        .find_map(|kind| match kind {
            MenuItemKind::Submenu(sub) => sub.get(id),
            _ => None,
        })
        .ok_or_else(|| format!("unknown menu item '{id}'"))
}

fn build_group(app: &AppHandle, group: &Group, all: &[Command]) -> tauri::Result<Submenu<Wry>> {
    let cmds: Vec<&Command> = all.iter().filter(|c| c.group == group.id).collect();
    let items = match group.id.as_str() {
        APP_MENU_GROUP => [group_items(app, &cmds)?, app_menu_tail(app)?].concat(),
        EDIT_GROUP => [edit_menu_head(app)?, group_items(app, &cmds)?].concat(),
        _ => group_items(app, &cmds)?,
    };
    submenu(app, &tr(&group.label), &items)
}

/// The order of a group's own items: `Some(command)` or `None` for a separator.
/// Both the builder and `indent_focus_options` read it, so positions agree.
fn group_layout<'a>(cmds: &[&'a Command]) -> Vec<Option<&'a Command>> {
    cmds.iter()
        .flat_map(|cmd| {
            let sep = SEPARATOR_AFTER.contains(&cmd.id.as_str()).then_some(None);
            std::iter::once(Some(*cmd)).chain(sep)
        })
        .collect()
}

fn group_items(app: &AppHandle, cmds: &[&Command]) -> tauri::Result<Vec<Item>> {
    group_layout(cmds)
        .into_iter()
        .map(|entry| match entry {
            Some(cmd) => command_item(app, cmd),
            None => separator(app),
        })
        .collect()
}

/// Positions, within a group's submenu, of the items drawn one level in.
fn indented_positions(cmds: &[&Command]) -> Vec<usize> {
    group_layout(cmds)
        .iter()
        .enumerate()
        .filter_map(|(i, entry)| entry.filter(|c| INDENTED_IDS.contains(&c.id.as_str())).map(|_| i))
        .collect()
}

/// Indents the Focus menu's options under their switches. Tauri menus have no
/// indentation, so this sets `NSMenuItem.indentationLevel` on the installed
/// menu. Must run on the main thread, after `set_menu`.
#[cfg(target_os = "macos")]
fn indent_focus_options() {
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSApplication;
    use objc2_foundation::NSString;

    let Some(mtm) = MainThreadMarker::new() else {
        log::warn!("Focus menu indentation skipped: not on the main thread");
        return;
    };
    let reg = registry();
    let Some(group) = reg.groups.iter().find(|g| g.id == FOCUS_GROUP) else { return };
    let cmds: Vec<&Command> = reg.commands.iter().filter(|c| c.group == FOCUS_GROUP).collect();
    let Some(bar) = NSApplication::sharedApplication(mtm).mainMenu() else { return };
    let Some(focus) = bar.itemWithTitle(&NSString::from_str(&tr(&group.label))).and_then(|item| item.submenu()) else {
        log::warn!("Focus menu indentation skipped: menu not found");
        return;
    };
    for i in indented_positions(&cmds) {
        match isize::try_from(i).ok().filter(|&i| i < focus.numberOfItems()) {
            Some(index) => focus.itemAtIndex(index).iter().for_each(|item| item.setIndentationLevel(1)),
            None => log::warn!("Focus menu indentation: no item at {i}"),
        }
    }
}

fn command_item(app: &AppHandle, cmd: &Command) -> tauri::Result<Item> {
    let accel = cmd.accelerator.as_deref();
    let id = cmd.id.as_str();
    if CHECK_IDS.contains(&id) {
        Ok(CheckMenuItem::with_id(app, id, tr(&cmd.label), true, false, accel)?.kind())
    } else {
        Ok(MenuItem::with_id(app, id, tr(&cmd.label), true, accel)?.kind())
    }
}

fn app_menu_tail(app: &AppHandle) -> tauri::Result<Vec<Item>> {
    Ok(vec![
        PredefinedMenuItem::services(app, Some(&tr("Services")))?.kind(),
        PredefinedMenuItem::hide(app, Some(&tr("Hide Margin")))?.kind(),
        PredefinedMenuItem::hide_others(app, Some(&tr("Hide Others")))?.kind(),
        PredefinedMenuItem::show_all(app, Some(&tr("Show All")))?.kind(),
        separator(app)?,
        MenuItem::with_id(app, QUIT_ID, tr("Quit Margin"), true, Some("CmdOrCtrl+Q"))?.kind(),
    ])
}

fn edit_menu_head(app: &AppHandle) -> tauri::Result<Vec<Item>> {
    Ok(vec![
        PredefinedMenuItem::undo(app, Some(&tr("Undo")))?.kind(),
        PredefinedMenuItem::redo(app, Some(&tr("Redo")))?.kind(),
        separator(app)?,
        PredefinedMenuItem::cut(app, Some(&tr("Cut")))?.kind(),
        PredefinedMenuItem::copy(app, Some(&tr("Copy")))?.kind(),
        PredefinedMenuItem::paste(app, Some(&tr("Paste")))?.kind(),
        PredefinedMenuItem::select_all(app, Some(&tr("Select All")))?.kind(),
        separator(app)?,
    ])
}

fn window_menu(app: &AppHandle) -> tauri::Result<Submenu<Wry>> {
    let items = vec![
        PredefinedMenuItem::minimize(app, Some(&tr("Minimize")))?.kind(),
        PredefinedMenuItem::maximize(app, Some(&tr("Zoom")))?.kind(),
        separator(app)?,
        PredefinedMenuItem::close_window(app, Some(&tr("Close Window")))?.kind(),
    ];
    let menu = submenu(app, &tr("Window"), &items)?;
    #[cfg(target_os = "macos")]
    menu.set_as_windows_menu_for_nsapp()?;
    Ok(menu)
}

fn mark_help_menu(submenu: &Submenu<Wry>) {
    #[cfg(target_os = "macos")]
    if let Err(err) = submenu.set_as_help_menu_for_nsapp() {
        log::warn!("failed to register Help menu: {err}");
    }
    #[cfg(not(target_os = "macos"))]
    let _ = submenu;
}

fn separator(app: &AppHandle) -> tauri::Result<Item> {
    Ok(PredefinedMenuItem::separator(app)?.kind())
}

fn submenu(app: &AppHandle, label: &str, items: &[Item]) -> tauri::Result<Submenu<Wry>> {
    let refs: Vec<&dyn IsMenuItem<Wry>> = items.iter().map(|i| i as &dyn IsMenuItem<Wry>).collect();
    Submenu::with_items(app, label, true, &refs)
}

#[cfg(test)]
mod tests {
    use super::*;
    use regex::Regex;

    const ACCELERATOR_PATTERN: &str = r"^(CmdOrCtrl|Ctrl|Alt|Shift|\+|[A-Za-z0-9,\[\]=\-])+$";

    #[test]
    fn menu_ids_are_unique_and_contain_known_commands() {
        let ids = menu_ids();
        let unique: HashSet<&String> = ids.iter().collect();

        assert!(!ids.is_empty(), "menu_ids() must not be empty");
        assert_eq!(unique.len(), ids.len(), "menu ids must be unique");
        assert!(ids.iter().any(|id| id == "newDoc"));
        assert!(ids.iter().any(|id| id == "welcomeGuide"));
    }

    #[test]
    fn accelerators_use_tauri_syntax() {
        let re = Regex::new(ACCELERATOR_PATTERN).expect("valid pattern");

        for cmd in registry().commands {
            if let Some(accel) = cmd.accelerator {
                assert!(
                    re.is_match(&accel),
                    "bad accelerator '{accel}' on '{}'",
                    cmd.id
                );
            }
        }
    }

    #[test]
    fn layout_tables_reference_real_command_ids() {
        let ids = menu_ids();

        for id in CHECK_IDS.iter().chain(SEPARATOR_AFTER) {
            assert!(
                ids.iter().any(|known| known == id),
                "unknown id '{id}' in layout table"
            );
        }
    }

    #[test]
    fn focus_options_are_indented_and_switches_are_not() {
        let reg = registry();
        let cmds: Vec<&Command> = reg.commands.iter().filter(|c| c.group == FOCUS_GROUP).collect();
        let layout = group_layout(&cmds);
        let indented: Vec<&str> = indented_positions(&cmds)
            .into_iter()
            .map(|i| layout[i].expect("an indented position is a command").id.as_str())
            .collect();
        assert_eq!(indented.len(), INDENTED_IDS.len(), "every option id exists in the Focus group");
        assert!(indented.contains(&"focusSentence") && indented.contains(&"hideReference"));
        for switch in ["focusToggle", "toggleTypewriter", "toggleSyntax", "toggleStyleCheck", "toggleAuthors"] {
            assert!(!indented.contains(&switch), "{switch} stays at the left edge");
        }
    }

    #[test]
    fn menu_commands_never_act_out_of_sight_of_the_settings_window() {
        assert_eq!(route(CLOSE_TAB_ID, false), Route::ToMain { raise: false });
        assert_eq!(route(CLOSE_TAB_ID, true), Route::CloseSettings);
        assert_eq!(route("bold", true), Route::ToMain { raise: true });
        assert_eq!(route("newDoc", true), Route::ToMain { raise: true });
        assert_eq!(route(QUIT_ID, true), Route::ToMain { raise: false });
        assert_eq!(route(SETTINGS_ID, true), Route::ToMain { raise: false });
        assert!(menu_ids().iter().any(|id| id == CLOSE_TAB_ID) && menu_ids().iter().any(|id| id == SETTINGS_ID));
    }
}
