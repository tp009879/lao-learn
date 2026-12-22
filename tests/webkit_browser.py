#!/usr/bin/env python3
"""One WebKit window the size of an iPhone, driven by lines of JSON on stdin. Used by tests/browsers.mjs.

    webkit_browser.py PROFILE_FOLDER USER_AGENT START_SCRIPT_FILE WIDTH HEIGHT

WebKit is the engine inside Safari. This is its Linux build, so it is close to an iPhone but not the same.
"""
import json, os, sys
import gi
gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.1')
from gi.repository import Gdk, GLib, Gtk, WebKit2

profile, agent, start, width, height = sys.argv[1:6]


def say(**o):
    sys.stdout.write('@@' + json.dumps(o) + '\n')
    sys.stdout.flush()


data = WebKit2.WebsiteDataManager(base_data_directory=os.path.join(profile, 'data'), base_cache_directory=os.path.join(profile, 'cache'))
context = WebKit2.WebContext.new_with_website_data_manager(data)
content = WebKit2.UserContentManager()
with open(start, encoding='utf-8') as f:
    content.add_script(WebKit2.UserScript.new(f.read(), WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None))
settings = WebKit2.Settings()
settings.set_user_agent(agent)
settings.set_property('enable-write-console-messages-to-stdout', True)
settings.set_property('media-playback-requires-user-gesture', False)
for name in ('enable-mock-capture-devices', 'enable-media-stream', 'enable-mediasource'):
    if settings.find_property(name):
        settings.set_property(name, True)
view = WebKit2.WebView(web_context=context, user_content_manager=content, settings=settings,
                       website_policies=WebKit2.WebsitePolicies(autoplay=WebKit2.AutoplayPolicy.ALLOW))
view.connect('permission-request', lambda v, r: (r.allow(), True)[1])
view.connect('web-process-terminated', lambda v, why: say(crash=str(why)))
window = Gtk.Window()
window.set_default_size(int(width), int(height))
window.add(view)
window.show_all()


def answer(i, finish):
    def done(v, result):
        try:
            say(id=i, ok=finish(result))
        except GLib.Error as e:
            say(id=i, error=e.message)
    return done


def script(result):
    value = view.call_async_javascript_function_finish(result)
    text = value.to_json(0)
    return None if text is None else json.loads(text)


def loaded(i):
    """Answers once, when the page has loaded or could not be opened."""
    ids = []

    def end(**o):
        for x in ids:
            view.disconnect(x)
        ids.clear()
        say(id=i, **o)
    ids.append(view.connect('load-failed', lambda v, ev, uri, err: (end(error=err.message), True)[1]))
    ids.append(view.connect('load-changed', lambda v, ev: end(ok=True) if ev == WebKit2.LoadEvent.FINISHED and ids else None))


waiting = b''


def read(source, condition):
    global waiting
    got = os.read(0, 1 << 20)
    if not got:
        Gtk.main_quit()
        return False
    *lines, waiting = (waiting + got).split(b'\n')
    return all([obey(json.loads(x)) for x in lines])


def obey(m):
    if m['do'] == 'open':
        loaded(m['id'])
        view.load_uri(m['url'])
    elif m['do'] == 'eval':
        view.call_async_javascript_function(m['body'], -1, None, None, None, None, answer(m['id'], script))
    elif m['do'] == 'shot':
        area = window.get_window()
        Gdk.pixbuf_get_from_window(area, 0, 0, area.get_width(), area.get_height()).savev(m['path'], 'png', [], [])
        say(id=m['id'], ok=True)
    elif m['do'] == 'quit':
        say(id=m['id'], ok=True)
        Gtk.main_quit()
        return False
    return True


GLib.io_add_watch(0, GLib.IO_IN | GLib.IO_HUP, read)
say(ready=f'{WebKit2.get_major_version()}.{WebKit2.get_minor_version()}.{WebKit2.get_micro_version()}')
Gtk.main()
sys.stdout.flush()
os._exit(0)  # WebKit's own clean-up can hang without a real screen
