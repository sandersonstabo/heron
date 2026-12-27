#version 450

layout(push_constant) uniform Triangle {
    vec4 positions[3];
    vec4 colours[3];
} shape;

layout(location = 0) out vec3 colour;

void main() {
    gl_Position = shape.positions[gl_VertexIndex];
    colour = shape.colours[gl_VertexIndex].rgb;
}
