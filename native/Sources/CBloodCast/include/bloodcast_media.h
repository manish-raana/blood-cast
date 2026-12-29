/* The boundary between BloodCast's Blood code and its native media library.
 *
 * Rules:
 *  - Blood decides, native moves media. No policy (retries, fallbacks, defaults) lives here.
 *  - No call blocks. Slow work runs on native queues and shows up in the next `bc_snapshot`.
 *  - Every call comes from the main thread.
 *  - `bc_wake_fd` becomes readable when a snapshot, frame, list or action changed.
 *  - Raw frames never cross into Blood. `bc_preview_take` and `bc_thumb_take` lend a
 *    CVPixelBuffer address that Blood hands straight to its Metal renderer.
 *  - Text is UTF-8 as (pointer, length). Functions that return text return the full length and
 *    write only when it fits, so a caller may ask with length 0 first.
 */
#ifndef BLOODCAST_MEDIA_H
#define BLOODCAST_MEDIA_H
#include <stddef.h>
#include <stdint.h>
/* Written by `blood build motion`: what decides where everything in the picture goes. */
#include "motion.h"

enum { BC_SOURCE_NONE = 0, BC_SOURCE_DISPLAY = 1, BC_SOURCE_WINDOW = 2, BC_SOURCE_APP = 3,
       /* Moving bars, a flash and a beep on every whole second. Reached only from the command line tools. */
       BC_SOURCE_TEST = 9,
       /* A still picture whose colours say which point of it one sees. For tests, too. */
       BC_SOURCE_MAP = 8 };

/* capture_state, camera_state, mic_state */
enum { BC_OFF = 0, BC_STARTING = 1, BC_ON = 2, BC_LOST = 3, BC_FAILED = 4, BC_DENIED = 5, BC_AWAY = 6 };

/* BcLink.state */
enum { BC_LINK_IDLE = 0, BC_LINK_CONNECTING = 1, BC_LINK_PUBLISHING = 2, BC_LINK_FAILED = 3 };

/* BcLink.error */
enum { BC_ERR_NONE = 0, BC_ERR_UNREACHABLE = 1, BC_ERR_TIMEOUT = 2, BC_ERR_REFUSED = 3,
       BC_ERR_DROPPED = 4, BC_ERR_ENCODER = 5, BC_ERR_TLS = 6, BC_ERR_ADDRESS = 7,
       /* The server took the connection but never answered the request to publish. */
       BC_ERR_IGNORED = 8 };

/* permissions */
enum { BC_PERM_SCREEN = 1, BC_PERM_CAMERA = 2, BC_PERM_MIC = 3,
       /* Seeing key presses of other apps, for shortcuts on screen; asking other apps where the text
          cursor is, for developer mode. Both are only used while the person has the feature on. */
       BC_PERM_KEYS = 4, BC_PERM_CARET = 5 };
enum { BC_PERM_UNASKED = 0, BC_PERM_GRANTED = 1, BC_PERM_REFUSED = 2 };

/* menu bar actions */
enum { BC_ACT_NONE = 0, BC_ACT_START = 1, BC_ACT_STOP = 2, BC_ACT_MIC = 3, BC_ACT_CAMERA = 4,
       BC_ACT_PRIVACY = 5, BC_ACT_SHOW = 6, BC_ACT_QUIT = 7, BC_ACT_RECORD = 8, BC_ACT_LOCK = 9, BC_ACT_MARK = 10 };

/* How many destinations can be sent to at once. Each has a slot from 0 on. */
enum { BC_SLOTS = 4 };

/* One destination's connection. */
typedef struct BcLink {
    uint64_t bytes_out;        /* bytes the socket accepted since this publish began */
    uint64_t frames_sent;      /* encoded frames handed to the connection, after any delay */
    uint64_t frames_dropped;   /* frames skipped because this connection couldn't keep up */
    uint64_t queue_bytes;      /* bytes waiting to be sent */
    int32_t  state;            /* BC_LINK_* */
    int32_t  error;            /* BC_ERR_* */
    uint32_t attempt;          /* the number bc_publish returned */
    uint32_t bitrate_kbps;     /* bytes accepted by the socket during the last second */
    uint32_t stalled_ms;       /* how long the socket has accepted nothing while data waits */
} BcLink;

typedef struct BcSnapshot {
    uint64_t frames_dropped;   /* frames that reached no destination: a late timer, or the encoder */
    int32_t  capture_state;
    int32_t  source_w;         /* pixels, before scaling */
    int32_t  source_h;
    int32_t  camera_state;
    int32_t  mic_state;
    uint32_t sources_rev;
    uint32_t devices_rev;
    float    mic_level;        /* 0 to 1, already 0 when muted */
    int32_t  hardware_encoder; /* 1 while VideoToolbox reports hardware encoding */
    int32_t  record_state;     /* BC_REC_* */
    uint32_t record_seconds;
    float    zoom;             /* 1 is the whole source */
    float    cam_x, cam_y;     /* where the webcam came to rest, as a share of the picture */
    /* Measured over the last second. */
    float    capture_fps;
    float    output_fps;
    float    render_ms;        /* one composed picture, waiting for the GPU included */
    float    encode_ms;        /* from handing a picture to the encoder until its packet is back */
    float    memory_mb;        /* what Activity Monitor calls memory */
    int32_t  cutout;           /* finding the person in the webcam picture: BC_OFF, BC_STARTING, BC_ON or BC_FAILED.
                                  Until it is on, all of the webcam picture is blurred */
    int32_t  faces;            /* how many faces the touch-up has found */
} BcSnapshot;

enum { BC_REC_OFF = 0, BC_REC_ON = 1, BC_REC_SAVED = 2, BC_REC_FAILED = 3 };

/* How the picture looks. Colours are 0xRRGGBB. */
typedef struct BcStyle {
    int32_t  background;       /* 0 black, 1 color_a, 2 color_a to color_b, 3 the screen blurred, 4 the picture from bc_picture */
    uint32_t color_a, color_b;
    float    border;           /* strength of the line around the screen, 0 to 1 */
    int32_t  cursor;           /* 0: part of the captured screen. 1: left out there and drawn on top */
    float    cursor_size;
    uint32_t cursor_color;     /* rings and highlight */
    int32_t  ripple, highlight, spotlight;
    int32_t  cam_mirror;
    float    cam_border, cam_shadow;
    int32_t  cam_back;         /* behind the person: 0 what is there, 1 a little blurred, 2 blurred, 3 cam_a to cam_b, 4 the picture from bc_picture,
                                  5 out of focus as through a lens, 6 further, with lights as discs */
    uint32_t cam_a, cam_b;
    float    cam_dim;          /* how much darker it is behind the person with 1, 2, 5 and 6, 0 to 1 */
    float    cam_frame;        /* width of the coloured frame, as a share of the picture's height */
    uint32_t frame_a, frame_b;
    /* Touching up faces, each 0 to 1: smoother skin, more light, clearer eyes. */
    float    cam_skin, cam_glow, cam_eyes;
    int32_t  cam_look;         /* the webcam's colours: 0 as they are, 1 warm, 2 rosy, 3 fresh, 4 film, 5 black and white */
    int32_t  keys;             /* show shortcuts */
    float    keys_size;
} BcStyle;

int32_t  bc_wake_fd(void);
void     bc_wake_clear(void);
void     bc_snapshot(BcSnapshot *out);
void     bc_link(int32_t slot, BcLink *out);

int32_t  bc_permission(int32_t what);
void     bc_permission_ask(int32_t what);
void     bc_permission_settings(int32_t what);
void     bc_relaunch(void);

/* JSON arrays: [{kind,id,title,app,w,h,slot}] and [{id,name,video}] */
void     bc_sources_refresh(void);
uint64_t bc_sources(uint8_t *out, size_t cap);
uint64_t bc_devices(uint8_t *out, size_t cap);
/* The next finished thumbnail: returns its pixel buffer and sets *slot, or returns 0. */
uint64_t bc_thumb_take(uint32_t *slot);

void     bc_canvas(int32_t w, int32_t h, int32_t fps);
void     bc_source(int32_t kind, uint64_t id);
void     bc_camera(const uint8_t *id, size_t len);   /* empty turns it off */
void     bc_mic(const uint8_t *id, size_t len);      /* empty turns it off */
void     bc_mic_muted(int32_t muted);
void     bc_system_audio(int32_t on);
/* What the director in `motion/` is told about zoom, layout and webcam. Changes glide in. */
void     bc_motion(const motion_Config *c);
void     bc_style(const BcStyle *s);
/* A background picture: a file, or empty for the desktop picture. `place` is 0 behind the screen and 1
 * behind the person in the webcam picture. Returns 0 if it can't be read. */
int32_t  bc_picture(int32_t place, const uint8_t *path, size_t len);
/* What to leave out while on. The microphone has its own switch. `text` is shown instead of the screen. */
void     bc_privacy(int32_t on, int32_t hide_screen, int32_t hide_camera, int32_t mute_sound, const uint8_t *text, size_t len);
/* Throws away everything that `bc_publish`'s delay still holds. The privacy card and silence of the
 * same length are sent in its place. Without a delay it does nothing. A recording isn't affected. */
void     bc_discard(void);
/* Bundle ids, one per line, of apps that must never be captured. */
void     bc_protect(const uint8_t *ids, size_t len);
uint64_t bc_preview_take(void);

/* Starts one connection attempt for a slot and returns its number. The key is used once and never stored
 * or logged. Everything is encoded once, so all slots in use must be given the same bitrates, keyframe
 * interval and delay. With `delay` everything is sent that many seconds late, and what is still held
 * when the last connection ends is discarded. */
uint32_t bc_publish(int32_t slot, const uint8_t *url, size_t url_len, const uint8_t *key, size_t key_len,
                    int32_t video_kbps, int32_t audio_kbps, int32_t keyframe_seconds, double delay);
void     bc_unpublish(int32_t slot);

/* Records to `path` (.mp4 or .mov). A path like "folder/.mp4" gets a name with the date, and an empty
 * folder is Movies/BloodCast. It shares the stream's encoder: while a stream is on, the stream's
 * bitrate counts, and otherwise `video_kbps`. With `notes` a .json file with the movements is written
 * next to it. */
void     bc_record(const uint8_t *path, size_t len, int32_t video_kbps, int32_t audio_kbps, int32_t notes);
void     bc_record_stop(void);
uint64_t bc_record_path(uint8_t *out, size_t cap);   /* the newest recording */
void     bc_record_mark(void);

/* Waits up to `ms` for the connection to say goodbye and for the recording to be saved. Only for
 * quitting. */
void     bc_shutdown(int32_t ms);

/* Menu bar item. `status` is shown beside the icon while live. */
void     bc_menubar(int32_t live, int32_t can_start, int32_t mic_on, int32_t has_mic, int32_t camera_on,
                    int32_t has_camera, int32_t private_on, int32_t recording, int32_t locked, const uint8_t *status, size_t status_len);
int32_t  bc_action_take(void);

/* Lets clicks between x0 and x1 (points) of the title bar reach the content. */
void     bc_titlebar(double x0, double x1);
void     bc_front(void);
/* Shows a file in Finder. */
void     bc_reveal(const uint8_t *path, size_t len);
/* macOS's own panel with portrait blur and studio light, for the camera in use. */
void     bc_camera_effects(void);
double   bc_now(void);
/* For automated tests: a pretend pointer in source coordinates, and a pretend shortcut. */
void     bc_test_pointer(double x, double y, int32_t down);
void     bc_test_shortcut(int32_t code, uint32_t letter, int32_t command);
/* Runs the main run loop, for the command line tools. */
void     bc_pump(double seconds);
#endif
