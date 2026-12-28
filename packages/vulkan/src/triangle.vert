#version 450

layout(location = 0) in vec2 position;
layout(location = 1) in vec3 ink;
layout(location = 0) out vec3 colour;

void main() {
    gl_Position = vec4(position, 0, 1);
    colour = ink;
}
