use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

pub struct Request {
    pub headers: String,
    pub body: Vec<u8>,
    pub instant: Instant,
}

pub struct Reply {
    pub status: &'static str,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

impl Reply {
    pub fn status(status: &'static str) -> Self {
        Self {
            status,
            headers: vec![],
            body: vec![],
        }
    }

    pub fn header(mut self, name: &str, value: &str) -> Self {
        self.headers.push((name.into(), value.into()));
        self
    }

    pub fn body(mut self, bytes: Vec<u8>) -> Self {
        self.body = bytes;
        self
    }
}

fn receive(stream: &mut TcpStream) -> Request {
    let instant = Instant::now();
    let mut reader = BufReader::new(&mut *stream);
    let mut headers = String::new();
    let mut length = 0;
    loop {
        let mut line = String::new();
        let read = reader.read_line(&mut line).unwrap();
        assert!(read > 0);
        if line == "\r\n" {
            break;
        }
        if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
            length = value.trim().parse::<usize>().unwrap();
        }
        headers.push_str(&line);
    }
    if headers
        .to_ascii_lowercase()
        .contains("expect: 100-continue")
    {
        reader
            .get_mut()
            .write_all(b"HTTP/1.1 100 Continue\r\n\r\n")
            .unwrap();
    }
    let mut body = vec![0; length];
    reader.read_exact(&mut body).unwrap();
    Request {
        headers,
        body,
        instant,
    }
}

pub fn serve(replies: Vec<Reply>) -> (String, JoinHandle<Vec<Request>>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let endpoint = format!("http://{}", listener.local_addr().unwrap());
    listener.set_nonblocking(true).unwrap();
    let task = thread::spawn(move || {
        let mut requests = Vec::new();
        for reply in replies {
            let deadline = Instant::now() + Duration::from_secs(8);
            let mut stream = loop {
                match listener.accept() {
                    Ok((stream, _)) => break stream,
                    Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                        assert!(Instant::now() < deadline, "no HTTP request before deadline");
                        thread::sleep(Duration::from_millis(5));
                    }
                    Err(error) => panic!("listener: {error}"),
                }
            };
            stream.set_nonblocking(false).unwrap();
            stream
                .set_read_timeout(Some(Duration::from_secs(5)))
                .unwrap();
            requests.push(receive(&mut stream));
            let mut headers = format!("HTTP/1.1 {}\r\nConnection: close\r\n", reply.status);
            if !reply.headers.iter().any(|(name, _)| {
                name.eq_ignore_ascii_case("content-length")
                    || name.eq_ignore_ascii_case("transfer-encoding")
            }) {
                headers.push_str(&format!("Content-Length: {}\r\n", reply.body.len()));
            }
            for (name, value) in reply.headers {
                headers.push_str(&format!("{name}: {value}\r\n"));
            }
            headers.push_str("\r\n");
            let _ = stream.write_all(headers.as_bytes());
            let _ = stream.write_all(&reply.body);
        }
        requests
    });
    (endpoint, task)
}

pub fn sample_png(color: [u8; 4]) -> Vec<u8> {
    use image::{ImageEncoder, Rgba, RgbaImage, codecs::png::PngEncoder};
    let mut bytes = vec![];
    let image = RgbaImage::from_pixel(2, 2, Rgba(color));
    PngEncoder::new(&mut bytes)
        .write_image(image.as_raw(), 2, 2, image::ExtendedColorType::Rgba8)
        .unwrap();
    bytes
}
