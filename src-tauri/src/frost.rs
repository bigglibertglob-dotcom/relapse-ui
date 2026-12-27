//! Asks the desktop to blur whatever is behind the window. A page can only blur
//! its own content, so on Wayland this goes through `ext-background-effect-v1`.
use gdk_wayland_sys::{gdk_wayland_display_get_wl_display, gdk_wayland_window_get_wl_surface};
use gtk::{gdk, glib::translate::ToGlibPtr, prelude::*};
use std::cell::RefCell;
use wayland_client::{
    backend::{Backend, ObjectId},
    globals::{registry_queue_init, GlobalListContents},
    protocol::{wl_compositor::WlCompositor, wl_region::WlRegion, wl_registry, wl_surface},
    Connection, Dispatch, EventQueue, Proxy, QueueHandle, WEnum,
};
use wayland_protocols::ext::background_effect::v1::client::{
    ext_background_effect_manager_v1::{self as manager, ExtBackgroundEffectManagerV1},
    ext_background_effect_surface_v1::ExtBackgroundEffectSurfaceV1,
};

/// Whether the desktop's blur is switched on right now.
#[derive(Default)]
struct State {
    blur: bool,
}

struct Frost {
    conn: Connection,
    queue: EventQueue<State>,
    state: State,
    compositor: WlCompositor,
    manager: ExtBackgroundEffectManagerV1,
    effect: Option<(ObjectId, ExtBackgroundEffectSurfaceV1)>,
}

thread_local! {
    // GTK stays on the main thread, and so does everything here
    static FROST: RefCell<Option<Frost>> = const { RefCell::new(None) };
}

fn error(e: impl std::fmt::Display) -> String {
    format!("Background blur: {e}")
}

fn connect(display: &gdk::Display) -> Result<Frost, String> {
    // SAFETY: the caller checked that this is a Wayland display. GDK owns the
    // connection and keeps it open for as long as the app runs.
    let backend = unsafe {
        let gdk: *mut gdk::ffi::GdkDisplay = display.to_glib_none().0;
        let raw = gdk_wayland_display_get_wl_display(gdk.cast());
        if raw.is_null() {
            return Err(error("no Wayland connection"));
        }
        Backend::from_foreign_display(raw.cast())
    };
    let conn = Connection::from_backend(backend);
    let (globals, mut queue) = registry_queue_init::<State>(&conn).map_err(error)?;
    let handle = queue.handle();
    let compositor = globals.bind(&handle, 1..=1, ()).map_err(error)?;
    let manager = globals.bind(&handle, 1..=1, ()).map_err(error)?;
    let mut state = State::default();
    queue.roundtrip(&mut state).map_err(error)?;
    Ok(Frost {
        conn,
        queue,
        state,
        compositor,
        manager,
        effect: None,
    })
}

/// Turns the blur on or off. False means this desktop will not show it.
pub fn set(window: &impl IsA<gtk::Widget>, on: bool) -> Result<bool, String> {
    let display = window.display();
    if display.type_().name() != "GdkWaylandDisplay" {
        return Ok(false);
    }
    let target = window.window().ok_or_else(|| error("no window yet"))?;
    FROST.with_borrow_mut(|slot| {
        if slot.is_none() {
            if !on {
                return Ok(false);
            }
            *slot = Some(connect(&display)?);
        }
        let Some(frost) = slot.as_mut() else {
            return Ok(false);
        };
        // SAFETY: the display is Wayland, so its windows are too, and the
        // surface is alive because `target` is.
        let surface = unsafe {
            let gdk: *mut gdk::ffi::GdkWindow = target.to_glib_none().0;
            let raw = gdk_wayland_window_get_wl_surface(gdk.cast());
            if raw.is_null() {
                return Err(error("no surface yet"));
            }
            ObjectId::from_ptr(wl_surface::WlSurface::interface(), raw.cast()).map_err(error)?
        };
        let handle = frost.queue.handle();
        // A surface may only have one effect, so keep it until GTK swaps surfaces
        if frost.effect.as_ref().is_none_or(|(id, _)| *id != surface) {
            if let Some((_, old)) = frost.effect.take() {
                old.destroy();
            }
            let proxy =
                wl_surface::WlSurface::from_id(&frost.conn, surface.clone()).map_err(error)?;
            let effect = frost.manager.get_background_effect(&proxy, &handle, ());
            frost.effect = Some((surface, effect));
        }
        if let Some((_, effect)) = &frost.effect {
            if on {
                let region = frost.compositor.create_region(&handle, ());
                region.add(0, 0, i32::MAX, i32::MAX);
                effect.set_blur_region(Some(&region));
                region.destroy();
            } else {
                effect.set_blur_region(None);
            }
        }
        frost.queue.roundtrip(&mut frost.state).map_err(error)?;
        // It takes effect with the next frame GTK draws
        window.queue_draw();
        Ok(frost.state.blur)
    })
}

impl Dispatch<ExtBackgroundEffectManagerV1, ()> for State {
    fn event(
        state: &mut Self,
        _: &ExtBackgroundEffectManagerV1,
        event: manager::Event,
        _: &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let manager::Event::Capabilities { flags } = event {
            state.blur = matches!(flags, WEnum::Value(f) if f.contains(manager::Capability::Blur));
        }
    }
}
impl Dispatch<wl_registry::WlRegistry, GlobalListContents> for State {
    fn event(
        _: &mut Self,
        _: &wl_registry::WlRegistry,
        _: wl_registry::Event,
        _: &GlobalListContents,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
    }
}
wayland_client::delegate_noop!(State: ignore WlCompositor);
wayland_client::delegate_noop!(State: ignore WlRegion);
wayland_client::delegate_noop!(State: ignore ExtBackgroundEffectSurfaceV1);

#[cfg(test)]
mod tests {
    use super::*;

    /// Uses the real desktop but never shows a window.
    #[test]
    #[ignore = "needs a Wayland desktop with blur"]
    fn desktop_accepts_blur() {
        gtk::glib::set_prgname(Some("relapse"));
        gtk::init().unwrap();
        assert_eq!(gtk::glib::prgname().as_deref(), Some("relapse"));
        let window = gtk::Window::new(gtk::WindowType::Toplevel);
        window.realize();
        assert_eq!(set(&window, true), Ok(true));
        assert_eq!(set(&window, false), Ok(true));
        assert_eq!(set(&window, true), Ok(true));
    }
}
