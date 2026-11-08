mod ai;
mod commands;
mod convert;
mod i18n;
mod lock;
mod textcheck;
mod display;
mod form_accessory;
mod haptics;
mod scan_text;
mod share;
#[cfg(target_os = "ios")]
mod presenter;
mod library_folder;
mod launch_links;
// The menu bar and the Settings window are the Mac's; iOS has its own (src/mobile).
#[cfg(desktop)]
mod menu;
#[cfg(mobile)]
#[path = "mobile/menu.rs"]
mod menu;
mod print;
mod scripting;
#[cfg(desktop)]
mod settings_window;
#[cfg(mobile)]
#[path = "mobile/settings_window.rs"]
mod settings_window;
mod watch;
mod writing_tools;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(i18n::plugin())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        // margin:// links (src/lib/urlScheme.ts); the scheme is declared in tauri.conf.json.
        .plugin(tauri_plugin_deep_link::init())
        .manage(watch::LibraryWatcher::default())
        .manage(ai::AiState::default())
        .setup(|app| {
            menu::attach(app)?;
            // A library in iCloud Drive or Dropbox is reopened before the page reads it (iOS).
            library_folder::restore(app.handle());
            // No WebKit ▲▼ Done bar above the keyboard: Margin has its own markup bar (iOS).
            form_accessory::hide();
            scripting::init(app.handle());
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            textcheck::check_texts,
            textcheck::spelling_guesses,
            textcheck::learn_word,
            textcheck::ignore_word,
            lock::app_lock,
            lock::app_unlock,
            lock::app_lock_info,
            commands::get_root,
            commands::set_root,
            commands::list_tree,
            commands::read_file,
            commands::write_file,
            commands::read_file_stamped,
            commands::stat_file,
            commands::create_file,
            commands::create_folder,
            commands::rename,
            commands::move_node,
            commands::trash_node,
            commands::list_trash,
            commands::restore,
            commands::purge,
            commands::empty_trash,
            commands::snapshot,
            commands::list_versions,
            commands::read_version,
            commands::read_meta,
            commands::write_meta,
            commands::search,
            commands::import_image,
            commands::import_template,
            commands::list_templates,
            commands::read_template,
            commands::save_bytes,
            commands::seed,
            commands::archive_library,
            commands::restore_archive,
            menu::set_menu_checked,
            menu::set_menu_label,
            commands::quit_app,
            print::print_page,
            print::print_paper,
            ai::ai_set_key,
            ai::ai_has_key,
            ai::ai_check_key,
            ai::ai_models,
            ai::ai_thinking,
            ai::ai_run,
            ai::ai_cancel,
            writing_tools::show_writing_tools,
            i18n::open_language_settings,
            scripting::set_front_document,
            display::reduce_transparency,
            haptics::haptic,
            scan_text::scan_text,
            share::share_file,
            library_folder::pick_folder,
            launch_links::take_launch_links,
            display::system_accent,
            settings_window::open_settings,
            convert::office_to_html,
            commands::read_authors,
            commands::write_authors,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_app, event| {
            // margin:// links reach the page through the deep-link plugin; noted here for diagnosis.
            if let tauri::RunEvent::Opened { urls } = &event {
                log::info!("opened by link: {}", urls.iter().map(|u| u.scheme()).collect::<Vec<_>>().join(", "));
            }
        });
}
